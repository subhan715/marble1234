/* Print + "Save as PDF" for every page.
   Pages call  parent.Output.print(document)  /  parent.Output.pdf(document).
   The page content is copied into a clean, hidden document (no menu, no buttons),
   so printing and PDF always look the same on laptop, tablet and phone. */
(function () {
  const BASE = location.href.split('#')[0].replace(/[^\/]*$/, '');
  const WIDTH = 1000;                                   /* desktop layout width used for the copy */

  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function buildHtml(d) {
    const src = d.querySelector('.content') || d.body;
    const clone = src.cloneNode(true);
    const a = src.querySelectorAll('input,select,textarea'), b = clone.querySelectorAll('input,select,textarea');
    a.forEach((el, i) => {                              /* keep what was typed / selected */
      const c = b[i]; if (!c) return;
      if (el.tagName === 'SELECT') { [].forEach.call(c.options, (o, k) => { o.selected = el.options[k] && el.options[k].selected; }); }
      else if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked) c.setAttribute('checked', ''); else c.removeAttribute('checked'); }
      else if (el.tagName === 'TEXTAREA') c.textContent = el.value;
      else c.setAttribute('value', el.value);
    });
    clone.querySelectorAll('.no-print-actions,.flash,script,.out-bar,[data-noprint]').forEach(n => n.remove());
    return '<!DOCTYPE html><html><head><meta charset="UTF-8"><base href="' + esc(BASE) + '">' +
      '<title>' + esc(d.title || 'Diamond Marble & Granite') + '</title>' +
      '<link rel="stylesheet" href="style.css">' +
      '<style>@page{size:A4;margin:10mm}html,body{background:#fff!important;height:auto!important;margin:0}' +
      '.layout{display:block!important}.content{margin:0!important;padding:12px!important;width:auto!important;max-width:none!important;background:#fff!important}' +
      '.print-page{border:none!important;max-width:100%!important;padding:6px!important}' +
      'table{width:100%}tr,.print-page{page-break-inside:avoid}</style></head>' +
      '<body><div class="layout"><div class="content">' + clone.innerHTML + '</div></div></body></html>';
  }

  function wrapHtml(title, inner) {
    return '<!DOCTYPE html><html><head><meta charset="UTF-8"><base href="' + esc(BASE) + '"><title>' + esc(title) + '</title>' +
      '<link rel="stylesheet" href="style.css"><style>html,body{background:#fff!important;height:auto!important;margin:0}' +
      '.content{margin:0!important;padding:14px!important;width:auto!important;max-width:none!important}table{width:100%}</style></head>' +
      '<body><div class="layout"><div class="content">' + inner + '</div></div></body></html>';
  }

  function makeFrame(html, visibleForPdf) {
    const f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:-20000px;top:0;border:0;width:' + WIDTH + 'px;height:1200px;visibility:hidden';
    document.body.appendChild(f);
    return new Promise(resolve => {
      f.onload = () => {
        const imgs = [].slice.call(f.contentDocument.images);
        const wait = imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }));
        Promise.all(wait).then(() => setTimeout(() => resolve(f), 80));
      };
      f.srcdoc = html;
    });
  }

  function say(d, msg) { try { (d.defaultView || window).alert(msg); } catch (e) { alert(msg); } }

  async function printHtml(html, d) {
    const isTouch = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    if (!isTouch) {
      try {
        const f = await makeFrame(html);
        const w = f.contentWindow;
        w.addEventListener('afterprint', () => setTimeout(() => f.remove(), 500));
        setTimeout(() => { try { f.remove(); } catch (e) {} }, 120000);
        w.focus(); w.print();
        return;
      } catch (e) { /* fall through to new tab */ }
    }
    /* phones/tablets (or if the quiet way failed): open the clean copy in a new tab and print it there */
    const page = html.replace('</body>', '<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},300)})<\/script></body>');
    const url = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
    const w = window.open(url, '_blank');
    if (!w) say(d || document, 'Your browser blocked the print window. Allow pop-ups for this site, or use "Save as PDF" instead.');
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  }
  function print(d) { return printHtml(buildHtml(d), d); }

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src + '?v=17'; s.onload = res;
      s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s);
    });
  }

  async function pdf(d) {
    try { await pdfHtml(buildHtml(d), d.title); }
    catch (e) { console.error(e); say(d, 'Could not make the PDF: ' + e.message + '\nTip: use Print and choose "Save as PDF".'); }
  }

  async function pdfHtml(html, title) {
    {
      if (!window.html2canvas) await loadScript('html2canvas.min.js');
      if (!(window.jspdf && window.jspdf.jsPDF)) await loadScript('jspdf.umd.min.js');
      const f = await makeFrame(html, true);
      const body = f.contentDocument.body;
      f.style.height = Math.max(body.scrollHeight, 400) + 'px';
      await new Promise(r => setTimeout(r, 60));
      const canvas = await window.html2canvas(body, { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: WIDTH, width: WIDTH });
      f.remove();
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
      const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight(), m = 8;
      const imgW = pw - 2 * m, pxPerMm = canvas.width / imgW, sliceH = Math.floor((ph - 2 * m) * pxPerMm);
      for (let y = 0, page = 0; y < canvas.height; y += sliceH, page++) {
        const h = Math.min(sliceH, canvas.height - y);
        const c = document.createElement('canvas'); c.width = canvas.width; c.height = h;
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, h);
        ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
        if (page) doc.addPage();
        doc.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', m, m, imgW, h / pxPerMm);
      }
      const name = (title || 'document').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'document';
      doc.save(name + '.pdf');
    }
  }

  /* ---- Product Report PDFs: one product (name) or every product (null) ---- */
  const n2 = v => (Number(v) || 0).toFixed(2);
  function productSection(sm, rows) {
    const left = Number(sm.stock_pieces) || 0, sold = Number(sm.pieces) || 0;
    let h = '<div style="page-break-inside:avoid;margin:0 0 6px"><h2 style="margin:14px 0 4px">' + esc(sm.item_name) + '</h2>' +
      '<table><thead><tr><th>Pieces sold</th><th>Pieces left</th><th>Total stock</th><th>Area sold</th><th>Area left</th><th>Sales amount</th><th>Profit</th></tr></thead><tbody><tr>' +
      '<td>' + sold + '</td><td>' + left + '</td><td><b>' + (sold + left) + '</b></td><td>' + n2(sm.area) + ' ' + esc(sm.unit || '') + '</td><td>' + n2(sm.stock_area) + ' ' + esc(sm.unit || '') +
      '</td><td>' + n2(sm.amount) + '</td><td>' + n2(sm.profit) + '</td></tr></tbody></table></div>';
    h += '<table><thead><tr><th>Date</th><th>Bill #</th><th>Customer</th><th>Size (W x L)</th><th>Pcs</th><th>Area</th><th>Price/Unit</th><th>Amount</th><th>Profit</th></tr></thead><tbody>';
    h += rows.length ? rows.map(r => '<tr><td>' + esc(r.invoice_date || '') + '</td><td>' + esc(r.invoice_no || '') + '</td><td>' + esc(r.customer_name || '') + '</td><td>' +
      n2(r.width) + ' x ' + n2(r.length) + '</td><td>' + (r.pieces || 0) + '</td><td>' + n2(r.area) + ' ' + esc(r.unit || '') + '</td><td>' + n2(r.price_per_unit) + '</td><td>' +
      n2(r.amount) + '</td><td>' + n2(r.profit) + '</td></tr>').join('') : '<tr><td colspan="9">No sales.</td></tr>';
    return h + '</tbody></table>';
  }
  async function productHtml(name) {
    const norm = s => String(s || '').trim().toLowerCase();
    const head = '<div class="print-header"><h1>Diamond Marble &amp; Granite</h1><div>Product Sales Report &mdash; ' + new Date().toLocaleDateString() + '</div></div>';
    const names = (await window.DB.get_product_sales(name || '')).summary.map(s => s.item_name);   /* a name (or part of one) or everything */
    let inner = head;
    for (const nm of names) {
      const data = await window.DB.get_product_sales(nm);
      const sm = data.summary.find(s => norm(s.item_name) === norm(nm));
      if (!sm) continue;
      inner += productSection(sm, data.rows.filter(r => norm(r.item_name) === norm(nm)));
    }
    const title = name ? 'Product Report - ' + name : 'Product Report - All Products';
    return { html: wrapHtml(title, inner), title };
  }
  async function productPdf(name) {
    try { const r = await productHtml(name); await pdfHtml(r.html, r.title); }
    catch (e) { console.error(e); alert('Could not make the PDF: ' + e.message); }
  }
  async function productPrint(name) {
    try { const r = await productHtml(name); await printHtml(r.html); }
    catch (e) { console.error(e); alert('Could not print: ' + e.message); }
  }
  let _names = null;                                   /* every product name, for the search suggestions */
  async function productNames() {
    if (_names) return _names;
    const seen = new Map();
    (await window.DB.get_product_sales('')).summary.forEach(s => seen.set(String(s.item_name).trim().toLowerCase(), s.item_name));
    try {
      const inv = await window.DB.get_inventory('');
      (inv || []).forEach(i => { if (i.item_name) seen.set(String(i.item_name).trim().toLowerCase(), i.item_name); });
    } catch (e) { /* sold products are enough */ }
    return (_names = [...seen.values()].sort((x, y) => x.localeCompare(y)));
  }

  window.Output = { print, pdf, pdfHtml, printHtml, productPdf, productPrint, productNames, buildHtml };
})();
