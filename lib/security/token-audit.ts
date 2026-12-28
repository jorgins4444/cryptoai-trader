export type AuditInput = { chainId: string; tokenAddress: string; pairAddress?: string };
export type AuditFinding = { level: "critical" | "high" | "medium" | "info"; code: string; message: string };
export type TokenAudit = {
  status: "approved" | "blocked" | "inconclusive";
  score: number | null;
  riskLevel: "low" | "medium" | "high" | "critical" | "unknown";
  chainId: string;
  tokenAddress: string;
  checkedAt: string;
  providers: string[];
  findings: AuditFinding[];
  metrics: Record<string, string | number | boolean | null>;
  summary: string;
};
const CHAINS: Record<string,string> = {
  ethereum:"1", bsc:"56", polygon:"137", arbitrum:"42161", optimism:"10",
  base:"8453", avalanche:"43114"
};
const HONEYPOT_CHAINS = new Set(["1","56","8453"]);
const truth = (v: unknown) => v === "1" || v === 1 || v === true;
const numeric = (v: unknown) => { const n=Number(v); return v === "" || v == null || !Number.isFinite(n) ? null : n; };

export async function auditToken(input: AuditInput): Promise<TokenAudit> {
  const chain = CHAINS[input.chainId.toLowerCase()];
  const findings: AuditFinding[] = [];
  const providers: string[] = [];
  const metrics: TokenAudit["metrics"] = {};
  const base = { chainId: input.chainId, tokenAddress: input.tokenAddress, checkedAt: new Date().toISOString() };
  if (!chain || !/^0x[a-fA-F0-9]{40}$/.test(input.tokenAddress)) {
    return {...base,status:"inconclusive",score:null,riskLevel:"unknown",providers,findings:[{level:"high",code:"UNSUPPORTED_CHAIN_OR_ADDRESS",message:"Auditoria automática disponível apenas para contratos EVM suportados; endereço inválido ou rede sem cobertura."}],metrics,summary:"Auditoria inconclusiva: rede ou endereço sem cobertura."};
  }
  const url = `https://api.gopluslabs.io/api/v1/token_security/${chain}?contract_addresses=${encodeURIComponent(input.tokenAddress.toLowerCase())}`;
  let security: Record<string, unknown> | undefined;
  try {
    const headers: Record<string,string> = {Accept:"application/json"};
    if (process.env.GOPLUS_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.GOPLUS_ACCESS_TOKEN}`;
    const response = await fetch(url,{headers,cache:"no-store",signal:AbortSignal.timeout(10000)});
    if (!response.ok) throw new Error(`GoPlus HTTP ${response.status}`);
    const body = await response.json() as {code?:number;result?:Record<string,Record<string,unknown>>};
    if (body.code !== 1) throw new Error("GoPlus não retornou resultado válido.");
    security = body.result?.[input.tokenAddress.toLowerCase()];
    if (!security) throw new Error("Contrato não encontrado na resposta da GoPlus.");
    providers.push("GoPlus Security");
  } catch (e) {
    return {...base,status:"inconclusive",score:null,riskLevel:"unknown",providers,findings:[{level:"high",code:"GOPLUS_UNAVAILABLE",message:e instanceof Error?e.message:"Falha na consulta GoPlus."}],metrics,summary:"Auditoria inconclusiva. A abertura de posição ficará bloqueada."};
  }
  const flags: [string,string,string][] = [
    ["is_honeypot","HONEYPOT","GoPlus identificou características de honeypot."],
    ["cannot_buy","CANNOT_BUY","O token pode impedir compras."],
    ["cannot_sell_all","CANNOT_SELL_ALL","Não é possível vender toda a posição."],
    ["is_blacklisted","BLACKLIST","O contrato possui mecanismo de blacklist."],
    ["hidden_owner","HIDDEN_OWNER","Foi identificado proprietário oculto."],
    ["can_take_back_ownership","OWNER_RECLAIM","O controle do contrato pode ser retomado."],
    ["owner_change_balance","OWNER_BALANCE_CONTROL","O proprietário pode alterar saldos."],
    ["selfdestruct","SELFDESTRUCT","O contrato apresenta função de autodestruição."],
    ["is_mintable","MINTABLE","O contrato permite emissão adicional de tokens."],
    ["transfer_pausable","TRANSFER_PAUSABLE","As transferências podem ser pausadas."],
    ["slippage_modifiable","SLIPPAGE_MODIFIABLE","A taxa/slippage pode ser alterada pelo administrador."],
  ];
  for (const [field,code,message] of flags) {
    metrics[field] = truth(security[field]);
    if (truth(security[field])) findings.push({level:["is_honeypot","cannot_buy","cannot_sell_all","owner_change_balance","hidden_owner","can_take_back_ownership"].includes(field)?"critical":"high",code,message});
  }
  const openSource = security.is_open_source;
  const inDex = security.is_in_dex;
  metrics.is_open_source = openSource === "1";
  metrics.is_in_dex = inDex === "1";
  if (openSource !== "1") findings.push({level:"high",code:"SOURCE_NOT_VERIFIED",message:"Código-fonte não está verificado ou não foi possível confirmar."});
  if (inDex !== "1") findings.push({level:"high",code:"NOT_IN_DEX",message:"GoPlus não confirmou mercado DEX ativo."});
  for (const field of ["buy_tax","sell_tax","transfer_tax"]) {
    const n=numeric(security[field]); metrics[field]=n;
    if (n === null) findings.push({level:"medium",code:`UNKNOWN_${field.toUpperCase()}`,message:`Taxa ${field.replace("_"," ")} não informada pela fonte.`});
    else if (n >= 0.10) findings.push({level:"critical",code:`EXCESSIVE_${field.toUpperCase()}`,message:`Taxa ${field.replace("_"," ")} de ${(n*100).toFixed(1)}% é excessiva.`});
    else if (n >= 0.05) findings.push({level:"high",code:`HIGH_${field.toUpperCase()}`,message:`Taxa ${field.replace("_"," ")} de ${(n*100).toFixed(1)}% é elevada.`});
    else if (n > 0.02) findings.push({level:"medium",code:`ELEVATED_${field.toUpperCase()}`,message:`Taxa ${field.replace("_"," ")} de ${(n*100).toFixed(1)}% merece atenção.`});
  }

  // Holder concentration (GoPlus percentages are fractions: 1 = 100%).
  type Holder = { address?: string; percent?: string | number; tag?: string; is_locked?: string | number; locked_detail?: { end_time?: string | number }[] };
  const holdersList = Array.isArray(security.holders) ? security.holders as Holder[] : [];
  const lpHolders = Array.isArray(security.lp_holders) ? security.lp_holders as Holder[] : [];
  const holderPercents = holdersList.map(h=>numeric(h.percent)).filter((v):v is number=>v!==null&&v>=0);
  const lpPercents = lpHolders.map(h=>numeric(h.percent)).filter((v):v is number=>v!==null&&v>=0);
  const top10Concentration = holderPercents.reduce((a,b)=>a+b,0);
  const largestHolder = holderPercents.length ? Math.max(...holderPercents) : null;
  metrics.top10_holder_concentration_pct = holderPercents.length ? Number((top10Concentration*100).toFixed(2)) : null;
  metrics.largest_holder_pct = largestHolder===null ? null : Number((largestHolder*100).toFixed(2));
  metrics.holder_count = numeric(security.holder_count);
  if (!holderPercents.length) findings.push({level:"high",code:"HOLDER_DISTRIBUTION_UNAVAILABLE",message:"Distribuição dos maiores holders indisponível; concentração não pôde ser verificada."});
  else {
    if(top10Concentration>=0.70) findings.push({level:"critical",code:"EXTREME_HOLDER_CONCENTRATION",message:`Os 10 maiores holders concentram aproximadamente ${(top10Concentration*100).toFixed(1)}% do supply.`});
    else if(top10Concentration>=0.50) findings.push({level:"high",code:"HIGH_HOLDER_CONCENTRATION",message:`Os 10 maiores holders concentram aproximadamente ${(top10Concentration*100).toFixed(1)}% do supply.`});
    if(largestHolder!==null&&largestHolder>=0.30) findings.push({level:"critical",code:"WHALE_SINGLE_WALLET",message:`Uma única carteira concentra aproximadamente ${(largestHolder*100).toFixed(1)}% do supply.`});
    else if(largestHolder!==null&&largestHolder>=0.15) findings.push({level:"high",code:"LARGE_SINGLE_HOLDER",message:`Uma única carteira concentra aproximadamente ${(largestHolder*100).toFixed(1)}% do supply.`});
  }
  const holders = numeric(security.holder_count);
  if (holders !== null && holders < 20) findings.push({level:"medium",code:"FEW_HOLDERS",message:`Número baixo de holders: ${holders}.`});

  // LP lock coverage: GoPlus reports the top LP holders and recognized lock/burn tags.
  const lpHolderCount=numeric(security.lp_holder_count);
  metrics.lp_holder_count=lpHolderCount;
  metrics.lp_top10_coverage_pct=lpPercents.length?Number((lpPercents.reduce((a,b)=>a+b,0)*100).toFixed(2)):null;
  if(!lpHolders.length) {
    findings.push({level:"high",code:"LP_LOCK_DATA_UNAVAILABLE",message:"Dados dos maiores detentores de LP indisponíveis; bloqueio da liquidez não pôde ser confirmado."});
  } else {
    const lockedPct=lpHolders.reduce((sum,h)=>{
      const tag=(h.tag??"").toLowerCase();
      const locked=truth(h.is_locked) || /burn|dead|black hole|0x0{6,}/i.test(tag) || /^0x0{40}$/i.test(h.address??"");
      return sum+(locked?(numeric(h.percent)??0):0);
    },0);
    metrics.lp_top10_locked_pct=Number((lockedPct*100).toFixed(2));
    const lockEnds=lpHolders.filter(h=>truth(h.is_locked)).flatMap(h=>Array.isArray(h.locked_detail)?h.locked_detail:[]).map(d=>numeric(d.end_time)).filter((v):v is number=>v!==null);
    metrics.lp_lock_latest_unlock=lockEnds.length?new Date(Math.max(...lockEnds)*1000).toISOString():null;
    if(lockedPct<0.50) findings.push({level:"high",code:"LP_MOSTLY_UNLOCKED",message:`Menos de 50% da participação LP observada entre os 10 maiores está bloqueada/queimada (${(lockedPct*100).toFixed(1)}%).`});
    else if(lockedPct<0.80) findings.push({level:"medium",code:"LP_PARTIALLY_LOCKED",message:`Apenas ${(lockedPct*100).toFixed(1)}% da participação LP observada está bloqueada/queimada.`});
    else findings.push({level:"info",code:"LP_LOCK_SIGNAL",message:`${(lockedPct*100).toFixed(1)}% da participação LP observada entre os 10 maiores está bloqueada/queimada.`});
  }

  // Creator reputation: inspect the creator address against GoPlus address-risk intelligence.
  const creator=typeof security.creator_address==="string"?security.creator_address:"";
  metrics.creator_address=creator||null;
  metrics.creator_percent=numeric(security.creator_percent)===null?null:Number((numeric(security.creator_percent)!*100).toFixed(2));
  if(creator && /^0x[a-fA-F0-9]{40}$/.test(creator)) {
    try {
      const addressUrl=`https://api.gopluslabs.io/api/v1/address_security/${encodeURIComponent(creator)}?chain_id=${chain}`;
      const headers:Record<string,string>={Accept:"application/json"};
      if(process.env.GOPLUS_ACCESS_TOKEN) headers.Authorization=`Bearer ${process.env.GOPLUS_ACCESS_TOKEN}`;
      const response=await fetch(addressUrl,{headers,cache:"no-store",signal:AbortSignal.timeout(10000)});
      if(!response.ok) throw new Error(`GoPlus Address Security HTTP ${response.status}`);
      const body=await response.json() as {code?:number;result?:Record<string,unknown>};
      if(body.code!==1 || !body.result) throw new Error("GoPlus não retornou reputação válida do criador.");
      providers.push("GoPlus Creator Address Risk");
      const creatorRisk=body.result;
      const maliciousCount=numeric(creatorRisk.number_of_malicious_contracts_created);
      metrics.creator_malicious_contracts_created=maliciousCount;
      metrics.creator_honeypot_related=truth(creatorRisk.honeypot_related_address);
      metrics.creator_phishing=truth(creatorRisk.phishing_activities);
      metrics.creator_stealing=truth(creatorRisk.stealing_attack);
      if(truth(creatorRisk.honeypot_related_address)||truth(creatorRisk.phishing_activities)||truth(creatorRisk.stealing_attack)||truth(creatorRisk.sanctioned)||truth(creatorRisk.doubt_list))
        findings.push({level:"critical",code:"CREATOR_FLAGGED_MALICIOUS",message:"Endereço criador associado a honeypots, phishing, roubo, sanções ou atividade suspeita."});
      if(maliciousCount!==null&&maliciousCount>0) findings.push({level:"critical",code:"CREATOR_MALICIOUS_DEPLOYMENTS",message:`GoPlus associa ${maliciousCount} contratos maliciosos a este criador.`});
    } catch(e) {
      findings.push({level:"high",code:"CREATOR_REPUTATION_UNAVAILABLE",message:e instanceof Error?e.message:"Não foi possível consultar o histórico do criador."});
    }
  } else {
    findings.push({level:"high",code:"CREATOR_UNKNOWN",message:"Endereço do criador não identificado; histórico de implantação não pôde ser verificado."});
  }
  if (HONEYPOT_CHAINS.has(chain)) {
    try {
      const params=new URLSearchParams({address:input.tokenAddress,chainID:chain});
      if(input.pairAddress) params.set("pair",input.pairAddress);
      const response=await fetch(`https://api.honeypot.is/v2/IsHoneypot?${params}`,{headers:{Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(10000)});
      if(!response.ok) throw new Error(`Honeypot.is HTTP ${response.status}`);
      const hp=await response.json() as {honeypotResult?:{isHoneypot?:boolean;honeypotReason?:string};simulationSuccess?:boolean;simulationResult?:{buyTax?:number;sellTax?:number}};
      providers.push("Honeypot.is");
      metrics.honeypot_simulation_success=hp.simulationSuccess === true;
      if(hp.honeypotResult?.isHoneypot === true) findings.push({level:"critical",code:"HONEYPOT_IS_DETECTED",message:`Honeypot.is detectou honeypot: ${hp.honeypotResult.honeypotReason??"motivo não informado"}`});
      if(hp.simulationSuccess !== true) findings.push({level:"high",code:"HONEYPOT_SIMULATION_FAILED",message:"A simulação de compra/venda não foi concluída com sucesso."});
      if(hp.simulationResult?.sellTax != null) metrics.honeypot_sell_tax=hp.simulationResult.sellTax;
    } catch(e) {
      findings.push({level:"high",code:"HONEYPOT_PROVIDER_UNAVAILABLE",message:e instanceof Error?e.message:"Falha na segunda fonte de auditoria."});
    }
  }
  const critical=findings.some(f=>f.level==="critical");
  const high=findings.some(f=>f.level==="high");
  const unknownTax=["buy_tax","sell_tax"].some(k=>metrics[k]===null);
  const sourceMissing=openSource!=="1" || inDex!=="1";
  const score=Math.max(0,100-findings.reduce((n,f)=>n+(f.level==="critical"?45:f.level==="high"?20:f.level==="medium"?8:0),0));
  const status:TokenAudit["status"]=critical||high||unknownTax||sourceMissing?"blocked":"approved";
  const riskLevel:TokenAudit["riskLevel"]=critical?"critical":high||unknownTax?"high":findings.some(f=>f.level==="medium")?"medium":"low";
  return {...base,status,score,riskLevel,providers,findings,metrics,summary:status==="approved"?"Nenhum sinal crítico identificado pelas fontes consultadas. Isso não garante segurança.":"Risco relevante ou dados insuficientes: a abertura da posição está bloqueada."};
}
