/** Staggered chat loop: ask the bot from anywhere, get the answer back. */
export function WhatsAppBot() {
  return (
    <div className="wa-bot" aria-hidden>
      <div className="wa-bot-head">
        <span className="wa-bot-dot" />
        <div>
          <strong>CrackAStore bot</strong>
          <span>Online · shop, packing desk, anywhere</span>
        </div>
      </div>
      <ul className="wa-bot-chat">
        <li className="wa-bot-you" style={{ animationDelay: "0.15s" }}>
          Aaj ke orders?
        </li>
        <li className="wa-bot-bot" style={{ animationDelay: "0.85s" }}>
          14 open · 3 packed · COD Rs 42,800
        </li>
        <li className="wa-bot-you" style={{ animationDelay: "1.7s" }}>
          Where is #1042?
        </li>
        <li className="wa-bot-bot" style={{ animationDelay: "2.4s" }}>
          With rider · Hamza · remitted Rs 6,650
        </li>
        <li className="wa-bot-you" style={{ animationDelay: "3.25s" }}>
          Pack Ayesha’s order
        </li>
        <li className="wa-bot-bot" style={{ animationDelay: "3.95s" }}>
          Done. Label ready for the scanner.
        </li>
      </ul>
      <div className="wa-bot-typing" style={{ animationDelay: "4.7s" }}>
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
