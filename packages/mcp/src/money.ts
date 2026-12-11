/** Convert integer paisa to PKR for tool results the model reads. */
export function paisaToPkr(paisa: number): number {
  return Math.round(paisa) / 100;
}

export function formatRs(paisa: number): string {
  const rs = paisaToPkr(paisa);
  return `Rs ${rs.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}
