// Run: npx tsx src/lib/receiptHtml.test.ts
import { buildReceiptHtml } from './receiptHtml';

const has = (html: string, s: string, want: boolean) => { if (html.includes(s) !== want) throw new Error(`${want ? 'missing' : 'unexpected'}: ${s}`); };
const html = buildReceiptHtml((k) => k, { mechanicName: 'Hasan <b>Usta</b>', lineItems: [{ key: 'labor', amount: 7250 }, { key: 'tow', amount: 3500 }], total: 10750 }, 'Lastik <script>x</script>');

has(html, '₺7.250', true);
has(html, 'quote.lineTow', true);
has(html, '₺10.750', true);
has(html, 'Hasan &lt;b&gt;Usta', true);
has(html, '<script>', false);
has(html, 'Kemal', false); // used to print sample data on every receipt
has(html, '₺6.750', false);
console.log('receiptHtml ok');
