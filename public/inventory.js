export function held(orders,id) {
  let settled=0n;
  for(const order of orders) {
    for(const [product,quantity] of order.items) {
      if(product===id) settled+=BigInt(quantity);
    }
  }
  return settled;
}

export function stockLeft(product,orders) {
  const left=product.stock.limit-held(orders,product.id);
  return left>0n?left:0n;
}

export function stockIssue(lines,orders) {
  return lines.find(([product,qty])=>qty>stockLeft(product,orders))?.[0]??null;
}

export function maximumQuantity(product,orders,balance) {
  const left=stockLeft(product,orders);
  const affordable=balance>0n?balance/product.price:0n;
  return affordable<left?affordable:left;
}
