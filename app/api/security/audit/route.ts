import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { auditToken } from "@/lib/security/token-audit";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:NextRequest) {
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) return NextResponse.json({error:"Autenticação necessária."},{status:401});
  let body:{chainId?:string;tokenAddress?:string;pairAddress?:string};
  try{body=await request.json() as typeof body;}catch{return NextResponse.json({error:"JSON inválido."},{status:400});}
  if(!body.chainId||!body.tokenAddress) return NextResponse.json({error:"Rede e endereço do contrato são obrigatórios."},{status:400});
  const audit=await auditToken({chainId:body.chainId,tokenAddress:body.tokenAddress,pairAddress:body.pairAddress});
  return NextResponse.json({audit},{status:audit.status==="inconclusive"?503:200,headers:{"Cache-Control":"no-store"}});
}
