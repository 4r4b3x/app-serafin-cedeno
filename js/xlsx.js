/* Generador minimo de archivos .xlsx (Office Open XML) sin dependencias externas.
   Permite crear libros reales de Excel que abren en Excel, LibreOffice y Google Sheets. */
(function (global) {
  'use strict';

  var STYLES = {
    normal: 0, title: 1, subtitle: 2, header: 3, currency: 4, percent: 5,
    bold: 6, wrap: 7, number: 8, center: 9, total: 10,
    totalCurrency: 11, totalPercent: 12, section: 13,
    grid: 14, gridCenter: 15, gridBold: 16, gridTotal: 17,
    titleCenter: 18, smallCenter: 19, smallLeft: 20,
    /* Estilos fieles al formato oficial CBIT (Arial, bordes finos/hair). */
    cbitTitle: 21, cbitInfo: 22, cbitInfoCenter: 23, cbitBoxHdr: 24,
    cbitBoxRot: 25, cbitBox: 26, cbitHdr10: 27, cbitHdr10Wrap: 28,
    cbitHdr11: 29, cbitHdr11Wrap: 30, cbitHdrTut: 31, cbitHdr9Rot: 32,
    cbitHdr9Justify: 33, cbitHdr8Wrap: 34, cbitHdr9: 35, cbitHdr9Wrap: 36,
    cbitHdr9RotB: 37, cbitHdr7: 38, cbitHdr6Wrap: 39, cbitHdr10Rot: 40,
    cbitHdr8: 41, cbitData: 42, cbitDataLeft: 43, cbitDataTut: 44,
    cbitTotalLabel: 45, cbitTotalBig: 46, cbitTotalNum: 47,
    cbitSign: 48, cbitSignLeft: 49, cbitSignBold: 50, cbitPlain10: 51,
    cbitSignLine: 52, cbitPlain10G: 53, cbitTitleWhite: 54, cbitInfoWhite: 55,
    cbitInfoBlackB: 56, cbitDataGen: 57, cbitDataH: 58, cbitDataHLeftC: 59,
    cbitDataHLeft: 60, cbitDataHCenter: 61
  };

  var encoder = new TextEncoder();

  function utf8(str) { return encoder.encode(str); }

  function esc(value) {
    return String(value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function colName(n) {
    var s = '';
    while (n > 0) {
      var m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  /* ---------- CRC32 y ZIP (metodo store, sin compresion) ---------- */
  var crcTable = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function concat(chunks) {
    var len = 0, i;
    for (i = 0; i < chunks.length; i++) len += chunks[i].length;
    var out = new Uint8Array(len), off = 0;
    for (i = 0; i < chunks.length; i++) { out.set(chunks[i], off); off += chunks[i].length; }
    return out;
  }

  function buildZip(files) {
    var now = new Date();
    var dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2)) & 0xFFFF;
    var dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
    var chunks = [], central = [], offset = 0;

    files.forEach(function (file) {
      var name = utf8(file.name);
      var data = file.data;
      var crc = crc32(data);
      var local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true);
      local.setUint16(8, 0, true);
      local.setUint16(10, dosTime, true);
      local.setUint16(12, dosDate, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, name.length, true);
      local.setUint16(28, 0, true);

      chunks.push(new Uint8Array(local.buffer), name, data);

      var cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true);
      cd.setUint16(4, 20, true);
      cd.setUint16(6, 20, true);
      cd.setUint16(8, 0x0800, true);
      cd.setUint16(10, 0, true);
      cd.setUint16(12, dosTime, true);
      cd.setUint16(14, dosDate, true);
      cd.setUint32(16, crc, true);
      cd.setUint32(20, data.length, true);
      cd.setUint32(24, data.length, true);
      cd.setUint16(28, name.length, true);
      cd.setUint16(30, 0, true);
      cd.setUint16(32, 0, true);
      cd.setUint16(34, 0, true);
      cd.setUint16(36, 0, true);
      cd.setUint32(38, 0, true);
      cd.setUint32(42, offset, true);
      central.push(new Uint8Array(cd.buffer), name);

      offset += 30 + name.length + data.length;
    });

    var centralSize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var eocd = new DataView(new ArrayBuffer(22));
    eocd.setUint32(0, 0x06054b50, true);
    eocd.setUint16(4, 0, true);
    eocd.setUint16(6, 0, true);
    eocd.setUint16(8, files.length, true);
    eocd.setUint16(10, files.length, true);
    eocd.setUint32(12, centralSize, true);
    eocd.setUint32(16, offset, true);
    eocd.setUint16(20, 0, true);

    return concat(chunks.concat(central, [new Uint8Array(eocd.buffer)]));
  }

  /* ---------- XML del libro ---------- */
  function styleIndex(name) {
    if (typeof name === 'number') return name;
    return STYLES[name] !== undefined ? STYLES[name] : 0;
  }

  function cellXml(cell, ref) {
    if (cell === null || cell === undefined) return '';
    var value = cell, style = null, formula = null;
    if (typeof cell === 'object' && !Array.isArray(cell)) {
      value = cell.v; style = cell.s; formula = cell.f;
    }
    var hasStyle = style !== null && style !== undefined;
    var s = hasStyle ? ' s="' + styleIndex(style) + '"' : '';

    if (formula) {
      var cached = typeof value === 'number' && isFinite(value) ? value : 0;
      return '<c r="' + ref + '"' + s + '><f>' + esc(formula) + '</f><v>' + cached + '</v></c>';
    }
    if (value === null || value === undefined || value === '') {
      return hasStyle ? '<c r="' + ref + '"' + s + '/>' : '';
    }

    if (typeof value === 'number') {
      if (!isFinite(value)) value = 0;
      return '<c r="' + ref + '"' + s + '><v>' + value + '</v></c>';
    }
    if (typeof value === 'boolean') {
      return '<c r="' + ref + '"' + s + ' t="b"><v>' + (value ? 1 : 0) + '</v></c>';
    }
    return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + esc(value) + '</t></is></c>';
  }

  function sheetXml(sheet) {
    var rows = sheet.rows || [];
    var colCount = 1;
    rows.forEach(function (r) { if (r && r.length > colCount) colCount = r.length; });

    var xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    xml += '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';

    if (sheet.pageSetup && sheet.pageSetup.fitToWidth) {
      xml += '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>';
    }

    const gridAttr = sheet.showGridLines === false ? ' showGridLines="0"' : '';
    if (sheet.freeze) {
      xml += '<sheetViews><sheetView' + gridAttr + ' workbookViewId="0"><pane ySplit="' + sheet.freeze + '" topLeftCell="A' + (sheet.freeze + 1) + '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A' + (sheet.freeze + 1) + '" sqref="A' + (sheet.freeze + 1) + '"/></sheetView></sheetViews>';
    } else {
      xml += '<sheetViews><sheetView' + gridAttr + ' workbookViewId="0"/></sheetViews>';
    }

    const fmtAttrs = ' defaultRowHeight="' + (sheet.defaultRowHeight || 15) + '"' +
      (sheet.defaultRowHeight ? ' customHeight="1"' : '') +
      (sheet.defaultColWidth ? ' defaultColWidth="' + sheet.defaultColWidth + '"' : '');
    xml += '<sheetFormatPr' + fmtAttrs + '/>';

    if (sheet.cols && sheet.cols.length) {
      xml += '<cols>';
      sheet.cols.forEach(function (c, i) {
        var w = typeof c === 'number' ? c : (c && c.w) || 12;
        xml += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
      });
      xml += '</cols>';
    }

    xml += '<sheetData>';
    rows.forEach(function (row, ri) {
      var r = ri + 1;
      var height = sheet.rowHeights && sheet.rowHeights[r] ? ' ht="' + sheet.rowHeights[r] + '" customHeight="1"' : '';
      if (!row || row.length === 0) { xml += '<row r="' + r + '"' + height + '/>'; return; }
      xml += '<row r="' + r + '"' + height + '>';
      row.forEach(function (cell, ci) { xml += cellXml(cell, colName(ci + 1) + r); });
      xml += '</row>';
    });
    xml += '</sheetData>';

    if (sheet.autoFilter) {
      xml += '<autoFilter ref="' + esc(sheet.autoFilter) + '"/>';
    }
    if (sheet.merges && sheet.merges.length) {
      xml += '<mergeCells count="' + sheet.merges.length + '">';
      sheet.merges.forEach(function (m) { xml += '<mergeCell ref="' + esc(m) + '"/>'; });
      xml += '</mergeCells>';
    }
    if (sheet.pageSetup) {
      var ps = sheet.pageSetup || {};
      var mg = ps.margins || {};
      xml += '<pageMargins left="' + (mg.left != null ? mg.left : 0.5) + '" right="' + (mg.right != null ? mg.right : 0.5) +
        '" top="' + (mg.top != null ? mg.top : 0.5) + '" bottom="' + (mg.bottom != null ? mg.bottom : 0.5) +
        '" header="' + (mg.header != null ? mg.header : 0.3) + '" footer="' + (mg.footer != null ? mg.footer : 0.3) + '"/>';
      xml += '<pageSetup paperSize="' + (ps.paperSize || 9) + '" orientation="' + (ps.orientation || 'portrait') + '"' +
        (ps.fitToWidth ? ' fitToWidth="' + ps.fitToWidth + '"' : '') +
        (ps.fitToHeight != null ? ' fitToHeight="' + ps.fitToHeight + '"' : '') + '/>';
    }
    xml += '</worksheet>';
    return xml;
  }

  function stylesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="22">' +
      '<font><sz val="11"/><color rgb="FF1F2937"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><b/><sz val="14"/><color rgb="FF0F4C5C"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF1F2937"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><i/><sz val="10"/><color rgb="FF6B7280"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><b/><sz val="12"/><color rgb="FF0F4C5C"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><sz val="9"/><color rgb="FF1F2937"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><b/><sz val="9"/><color rgb="FF1F2937"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><b/><sz val="20"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>' +
      '<font><b/><sz val="20"/><color rgb="FFFFFFFF"/><name val="Arial"/><family val="2"/></font>' +
      '<font><b/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>' +
      '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/><family val="2"/></font>' +
      '<font><sz val="10"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>' +
      '<font><sz val="9"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>' +
      '<font><b/><sz val="9"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>' +
      '<font><b/><sz val="8"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>' +
      '<font><b/><sz val="7"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>' +
      '<font><b/><sz val="6"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>' +
      '<font><sz val="12"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>' +
      '<font><sz val="26"/><color rgb="FFFFFFFF"/><name val="Arial"/><family val="2"/></font>' +
      '<font><b/><sz val="12"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>' +
      '</fonts>' +
      '<fills count="6">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF0F4C5C"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFF00FF"/><bgColor indexed="64"/></patternFill></fill>' +
      '</fills>' +
      '<borders count="8">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>' +
      '<border><left/><right/><top style="thin"><color rgb="FF94A3B8"/></top><bottom/><diagonal/></border>' +
      '<border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/><diagonal/></border>' +
      '<border><left style="hair"/><right style="hair"/><top style="hair"/><bottom style="hair"/><diagonal/></border>' +
      '<border><left style="medium"/><right style="medium"/><top style="medium"/><bottom style="medium"/><diagonal/></border>' +
      '<border><left/><right/><top style="hair"/><bottom/><diagonal/></border>' +
      '<border><left/><right/><top/><bottom style="hair"/><diagonal/></border>' +
      '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="62">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
      '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="3" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
      '<xf numFmtId="4" fontId="3" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
      '<xf numFmtId="10" fontId="3" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
      '<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="8" fillId="0" borderId="4" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="10" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="0" fontId="10" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="10" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="12" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" textRotation="90"/></xf>' +
      '<xf numFmtId="0" fontId="12" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="10" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="10" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="13" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="13" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="12" fillId="0" borderId="4" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="14" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" textRotation="90"/></xf>' +
      '<xf numFmtId="0" fontId="15" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="justify" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="16" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="15" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="15" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="15" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" textRotation="90"/></xf>' +
      '<xf numFmtId="0" fontId="17" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="18" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="10" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" textRotation="90"/></xf>' +
      '<xf numFmtId="0" fontId="16" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="19" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="19" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="19" fillId="0" borderId="4" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="13" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="20" fillId="5" borderId="5" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="21" fillId="5" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
      '<xf numFmtId="0" fontId="12" fillId="0" borderId="6" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="12" fillId="0" borderId="6" xfId="0" applyFont="1" applyBorder="1"/>' +
      '<xf numFmtId="0" fontId="13" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="0" fontId="12" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
      '<xf numFmtId="0" fontId="12" fillId="0" borderId="7" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      /* 53: Arial 10 sin alineacion (celdas vacias del oficial usan general). */
      '<xf numFmtId="0" fontId="12" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      /* 54: titulo en blanco (Arial 20 negrita, sin borde). */
      '<xf numFmtId="0" fontId="9" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      /* 55/56: etiquetas de la fila 4 (Arial 10 negrita, centradas). */
      '<xf numFmtId="0" fontId="11" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="10" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      /* 57: celda de datos con alineacion general (J45 en el oficial). */
      '<xf numFmtId="0" fontId="19" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
      /* 58-61: bloque de datos de las filas 48-66 (borde hair, alineacion general). */
      '<xf numFmtId="0" fontId="19" fillId="0" borderId="4" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="19" fillId="0" borderId="4" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="19" fillId="0" borderId="4" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="19" fillId="0" borderId="4" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" wrapText="1"/></xf>' +
      '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '<dxfs count="0"/>' +
      '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>' +
      '</styleSheet>';
  }

  function buildBook(sheets) {
    if (!sheets || !sheets.length) throw new Error('El libro necesita al menos una hoja');

    var used = {};
    var clean = sheets.map(function (sheet, index) {
      var name = String(sheet.name || ('Hoja ' + (index + 1))).replace(/[\[\]:*?\/\\]/g, ' ').trim() || ('Hoja ' + (index + 1));
      name = name.slice(0, 31);
      var base = name, n = 2;
      while (used[name]) { name = (base.slice(0, 28) + ' ' + n).slice(0, 31); n++; }
      used[name] = true;
      return Object.assign({}, sheet, { name: name });
    });

    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';

    var sheetEntries = '';
    var definedNames = '';
    var workbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';

    clean.forEach(function (sheet, i) {
      contentTypes += '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      sheetEntries += '<sheet name="' + esc(sheet.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
      workbookRels += '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
      if (sheet.printArea) {
        var quoted = "'" + String(sheet.name).replace(/'/g, "''") + "'";
        definedNames += '<definedName name="_xlnm.Print_Area" localSheetId="' + i + '">' + esc(quoted + '!' + sheet.printArea) + '</definedName>';
      }
    });

    contentTypes += '</Types>';
    workbookRels += '<Relationship Id="rId' + (clean.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    var workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="20000" windowHeight="12000"/></bookViews>' +
      '<sheets>' + sheetEntries + '</sheets>' +
      (definedNames ? '<definedNames>' + definedNames + '</definedNames>' : '') +
      '<calcPr calcId="191029" fullCalcOnLoad="1"/>' +
      '</workbook>';

    var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    var files = [
      { name: '[Content_Types].xml', data: utf8(contentTypes) },
      { name: '_rels/.rels', data: utf8(rootRels) },
      { name: 'xl/workbook.xml', data: utf8(workbook) },
      { name: 'xl/_rels/workbook.xml.rels', data: utf8(workbookRels) },
      { name: 'xl/styles.xml', data: utf8(stylesXml()) }
    ];

    clean.forEach(function (sheet, i) {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: utf8(sheetXml(sheet)) });
    });

    return buildZip(files);
  }

  function download(filename, sheets) {
    var bytes = buildBook(sheets);
    var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  global.XLSX = { build: buildBook, download: download, styles: STYLES };
})(typeof window !== 'undefined' ? window : globalThis);
