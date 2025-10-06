export function assertArea(area) {
  const ok = ['MOSTRADOR','MAYOREO','PROYECTOS'];
  if (!ok.includes(area)) {
    const err = new Error('Área inválida'); err.status = 400; throw err;
  }
}

export function assertPrioridad(p) {
  const n = Number(p);
  if (![1,2,3].includes(n)) { const e = new Error('Prioridad inválida'); e.status=400; throw e; }
  return n;
}

export function assertEstado(est) {
  const ok = ['EN_COLA','ARMANDO','ATENDIENDO','CERRADO'];
  if (!ok.includes(est)) { const e = new Error('Estado inválido'); e.status=400; throw e; }
  return est;
}
