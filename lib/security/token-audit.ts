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
  const holders = numeric(security.holder_count); metrics.holder_count=holders;
  if (holders !== null && holders < 20) findings.push({level:"medium",code:"FEW_HOLDERS",message:`Número baixo de holders: ${holders}.`});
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
