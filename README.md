# Suica Saver

> Keep track of your Japanese IC card balance (Suica, Pasmo, ICOCA, …) right on
> your TREK dashboard — book charges and expenses manually and get warned
> before the balance runs low at the ticket gate.

![Suica Saver widget in normal and low-balance state](docs/screenshot.png)

## What it does

Suica Saver adds a compact **sidebar widget** to the TREK dashboard that mirrors
the balance of your prepaid IC card. There is no official API for these cards,
so the plugin is a deliberately simple, fully manual companion: after you top up
a card at the station, tap the **+¥1,000** or **+¥3,000** chip; after a ride or
a konbini run, book the expense through the inline **− Spend** field. If the
real card and the widget ever drift apart, the small **Set balance** link lets
you correct the stored amount to whatever the card reader shows.

The widget shows the current balance in yen (no decimals, locale-aware
thousands separator), the configured card type as a chip, and — once the
balance drops below your configured threshold — a red **low** warning pill plus
a red balance, so you know to recharge before you're stuck at the gate. Every
booking is confirmed with a toast and recorded in a small ledger (kind, amount,
resulting balance, timestamp); the balance never goes below ¥0. The UI is
localized in German and English and follows TREK's light/dark theme.

Everything is stored locally in the plugin's own database. The plugin makes
**no network requests at all** — it requests no `http:outbound` permission and
declares no egress hosts.

## Screenshots

![Two widget states: a healthy Suica balance and a Pasmo balance below the warning threshold](docs/screenshot.png)

Left: healthy balance. Right: balance below the warning threshold — the balance
turns red and the "niedrig"/"low" pill appears.

## Permissions

| Permission | Why |
|---|---|
| `db:own` | The only permission requested. Stores the per-user balance and the booking ledger (charges, spends, corrections) in the plugin's **own private SQLite database** — never in TREK's core database. Nothing leaves your TREK instance. |

## Setup

1. Install **Suica Saver** from the TREK plugin registry (Admin → Plugins →
   Discover) and activate it.
2. Optional settings (per user):
   - **Karte / card type** — Suica, Pasmo, ICOCA or other; only changes the
     chip label in the widget.
   - **Warnschwelle (¥) / low threshold** — balance below which the warning
     appears. Defaults to ¥1000 when left empty.

   Note: on TREK 3.2.0 user-scoped settings are not yet delivered to plugin
   backends, so the widget falls back to the defaults (Suica, ¥1000) until
   your TREK version surfaces them.
3. Open the dashboard: the **IC-Karte** widget appears in the sidebar. Set your
   current card balance once via **Set balance**, then book top-ups and
   expenses as they happen.

## Development

```bash
npx trek-plugin-sdk dev       # local dev server on http://localhost:4317
npx trek-plugin-sdk validate .
npx trek-plugin-sdk pack .
```

Routes: `GET /state`, `POST /charge`, `POST /spend`, `POST /set`
(all authenticated; amounts are positive integer yen).

## License

MIT — see [LICENSE](LICENSE).

---

[![Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20me-FF00FF?logo=kofi&logoColor=white)](https://ko-fi.com/fbnlrz) [![Buy Me A Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-Japan%202027-00FFFF?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/fbnlrz)
