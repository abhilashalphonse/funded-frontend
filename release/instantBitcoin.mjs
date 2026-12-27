import assert from "node:assert/strict";

export function instantBitcoin(input) {
  let source=input;
  const edit=(before,after)=>{
    assert.equal(source.split(before).length,2,"Unexpected Instant checkout boundary "+before.slice(0,64));
    source=source.replace(before,()=>after);
  };
  edit('r.length>1?`grid-cols-2`:`grid-cols-1`','r.length===3?`grid-cols-1 sm:grid-cols-3`:r.length>1?`grid-cols-2`:`grid-cols-1`');
  edit('p=e.upiQuote?[fy,dy]:[dy],m=f?', 'p=[...(e.upiQuote?[fy]:[]),dy,...(e.bitcoinEnabled===true?[{id:"BTC",label:"Bitcoin (BTC)",icon:Wt}]:[])],m=f?');
  edit('methods:p,onChange:e.upiQuote?e=>','methods:p,onChange:p.length>1?e=>');
  edit('children:`Send USDT over TRON (TRC20). The secure payment instructions include the exact amount and deposit address.`',
    'children:c==="BTC"?"Pay with BTC on the Bitcoin network. Check the exact amount, address and quote expiry before sending.":"Send USDT over TRON (TRC20). The secure payment instructions include the exact amount and deposit address."');
  edit('m+(f?` with UPI →`:` with USDT TRC20 →`)','m+(f?` with UPI →`:c==="BTC"?` with Bitcoin →`:` with USDT TRC20 →`)');
  edit('function py({instructions:e}){let','function py({instructions:e}){const bitcoin=e.currency==="BTC";let');
  edit('"aria-label":`USDT payment instructions`','"aria-label":bitcoin?"Bitcoin payment instructions":"USDT payment instructions"');
  edit('children:`USDT · TRON (TRC20)`','children:bitcoin?"Bitcoin · BTC mainnet":"USDT · TRON (TRC20)"');
  edit('children:[e.payAmount,` USDT`]','children:[e.payAmount,bitcoin?" BTC":" USDT"]');
  edit('n.status===`EXPIRED`||n.instructions?.expired?', 'n.status===`EXPIRED`||n.instructions?.expired||n.bitcoinInstructions?.expired?');
  edit('n.instructions?.address&&(0,J.jsx)(py,{instructions:n.instructions})',
    'n.paymentMethod==="BTC"?n.bitcoinInstructions?.currency==="BTC"&&n.bitcoinInstructions?.network==="Bitcoin"&&n.bitcoinInstructions.address&&(0,J.jsx)(py,{instructions:n.bitcoinInstructions}):n.paymentMethod==="USDT_TRX"&&n.instructions?.currency==="USDT"&&n.instructions.network==="TRC20"&&n.instructions.address&&(0,J.jsx)(py,{instructions:n.instructions})');
  return source;
}
