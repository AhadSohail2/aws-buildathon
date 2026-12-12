import { Money } from "@crackastore/ui";

const ROWS = [
  { id: "1042", name: "Hamza Ahmed", city: "Karachi", amount: 665000 },
  { id: "1043", name: "Ayesha Khan", city: "Lahore", amount: 420000 },
  { id: "1044", name: "Bilal Raza", city: "Faisalabad", amount: 890000 },
];

/** A paper khata on the dark desk. Illustrative amounts, not live data. */
export function Ledger() {
  return (
    <div className="ledger" aria-hidden>
      <article className="ledger-sheet">
        <header>
          <div>
            <p>Khata · this week</p>
            <strong>Cash on delivery</strong>
          </div>
          <span className="stamp">Settled</span>
        </header>
        <ul className="ledger-rows">
          {ROWS.map((row) => (
            <li key={row.id}>
              <span>
                #{row.id} {row.name}
                <small>{row.city}</small>
              </span>
              <span>
                <Money amount={row.amount} />
              </span>
            </li>
          ))}
        </ul>
        <div className="ledger-foot">
          <div>
            <p>Remitted this week</p>
            <strong>
              <Money amount={27060000} variant="inherit" />
            </strong>
            <div className="ledger-bar">
              <i />
            </div>
          </div>
        </div>
      </article>
      <p className="ledger-slip">
        <b>Parcel #1042 verified</b>
        <span>Packed, labelled, ready for the rider.</span>
      </p>
    </div>
  );
}
