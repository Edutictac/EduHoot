// Paquet SCORM d'un qüestionari per al mode Solo (W4): un ZIP amb un embolcall
// que mostra /solo/?id=…&scorm=1 en un iframe i passa la nota final a l'LMS
// (Moodle, AULES…) amb l'API SCORM 1.2 o 2004. Es genera en el navegador, sense
// servidor, i no porta el qüestionari: carrega sempre la versió actual d'EduHoot.
// Només /solo/?scorm=1 es pot incrustar en l'LMS (veure server/csp.js); no cal configurar res.
(function(root){
    var PASS_PERCENT = 50;

    function xmlEscape(text){
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
    }

    function slug(text){
        var base = String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
            .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
        return base || 'quiz';
    }

    // Identificador XML segur (ha de començar per lletra).
    function xmlId(text){
        return 'eduhoot-' + String(text).replace(/[^A-Za-z0-9_.-]/g, '_');
    }

    function manifest12(opts){
        var title = xmlEscape(opts.title);
        return '<?xml version="1.0" encoding="UTF-8"?>\n' +
            '<manifest identifier="' + xmlEscape(xmlId(opts.quizId)) + '" version="1"\n' +
            '  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"\n' +
            '  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"\n' +
            '  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"\n' +
            '  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">\n' +
            '  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>\n' +
            '  <organizations default="org1">\n' +
            '    <organization identifier="org1"><title>' + title + '</title>\n' +
            '      <item identifier="item1" identifierref="res1"><title>' + title + '</title></item>\n' +
            '    </organization>\n' +
            '  </organizations>\n' +
            '  <resources>\n' +
            '    <resource identifier="res1" type="webcontent" adlcp:scormtype="sco" href="index.html">\n' +
            '      <file href="index.html"/><file href="eduhoot-scorm.js"/>\n' +
            '    </resource>\n' +
            '  </resources>\n' +
            '</manifest>\n';
    }

    function manifest2004(opts){
        var title = xmlEscape(opts.title);
        return '<?xml version="1.0" encoding="UTF-8"?>\n' +
            '<manifest identifier="' + xmlEscape(xmlId(opts.quizId)) + '" version="1"\n' +
            '  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"\n' +
            '  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"\n' +
            '  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n' +
            '  <metadata><schema>ADL SCORM</schema><schemaversion>2004 4th Edition</schemaversion></metadata>\n' +
            '  <organizations default="org1">\n' +
            '    <organization identifier="org1"><title>' + title + '</title>\n' +
            '      <item identifier="item1" identifierref="res1"><title>' + title + '</title></item>\n' +
            '    </organization>\n' +
            '  </organizations>\n' +
            '  <resources>\n' +
            '    <resource identifier="res1" type="webcontent" adlcp:scormType="sco" href="index.html">\n' +
            '      <file href="index.html"/><file href="eduhoot-scorm.js"/>\n' +
            '    </resource>\n' +
            '  </resources>\n' +
            '</manifest>\n';
    }

    // Programa de l'embolcall: troba l'API de l'LMS, escolta el resultat de Solo i el passa.
    var WRAPPER_JS = [
        '(function(){',
        '  var cfg = window.EDUHOOT_SCORM;',
        '  var is2004 = cfg.version === "2004";',
        '  var frame = document.getElementById("eduhoot-frame");',
        '  var notice = document.getElementById("eduhoot-notice");',
        '  function findApi(win){',
        '    for(var i = 0; win && i < 20; i++){',
        '      var api = is2004 ? win.API_1484_11 : win.API;',
        '      if(api) return api;',
        '      if(win === win.parent) break;',
        '      win = win.parent;',
        '    }',
        '    return null;',
        '  }',
        '  var api = findApi(window) || (window.opener ? findApi(window.opener) : null);',
        '  var open = false, finished = false, best = -1;',
        '  function call(name12, name2004, a, b){',
        '    if(!api) return "";',
        '    var fn = api[is2004 ? name2004 : name12];',
        '    try{ return typeof b === "undefined" ? fn.call(api, a) : fn.call(api, a, b); }catch(e){ return ""; }',
        '  }',
        '  var get = function(key){ return String(call("LMSGetValue", "GetValue", key) || ""); };',
        '  var set = function(key, value){ call("LMSSetValue", "SetValue", key, String(value)); };',
        '  var commit = function(){ call("LMSCommit", "Commit", ""); };',
        '  // No se habla con el LMS hasta que hay un resultado: abrir la actividad sin jugar no registra intento ni nota (#40-8).',
        '  function ensureOpen(){',
        '    if(open) return true;',
        '    if(!api || finished) return false;',
        '    open = String(call("LMSInitialize", "Initialize", "")) === "true";',
        '    if(!open) return false;',
        '    var prev = parseFloat(get(is2004 ? "cmi.score.raw" : "cmi.core.score.raw"));',
        '    if(!isNaN(prev)) best = prev;',
        '    return true;',
        '  }',
        '  function start(){',
        '    if(!api){ notice.hidden = false; }',
        '  }',
        '  function report(data){',
        '    if(!ensureOpen()) return;',
        '    var total = Number(data.total) || 0;',
        '    if(total <= 0){',
        '      set(is2004 ? "cmi.completion_status" : "cmi.core.lesson_status", "completed");',
        '      commit();',
        '      return;',
        '    }',
        '    var percent = Math.round((Number(data.correct) || 0) / total * 100);',
        '    if(percent < best) return;',
        '    best = percent;',
        '    var passed = percent >= cfg.passPercent;',
        '    if(is2004){',
        '      set("cmi.score.min", 0); set("cmi.score.max", 100);',
        '      set("cmi.score.raw", percent); set("cmi.score.scaled", (percent / 100).toFixed(4));',
        '      set("cmi.completion_status", "completed");',
        '      set("cmi.success_status", passed ? "passed" : "failed");',
        '    }else{',
        '      set("cmi.core.score.min", 0); set("cmi.core.score.max", 100);',
        '      set("cmi.core.score.raw", percent);',
        '      set("cmi.core.lesson_status", passed ? "passed" : "failed");',
        '    }',
        '    commit();',
        '  }',
        '  function finish(){',
        '    if(finished || !open) return;',
        '    finished = true;',
        '    commit();',
        '    call("LMSFinish", "Terminate", "");',
        '  }',
        '  window.addEventListener("message", function(event){',
        '    if(event.origin !== cfg.origin || event.source !== frame.contentWindow) return;',
        '    var data = event.data;',
        '    if(data && data.type === "eduhoot:result") report(data);',
        '  });',
        '  window.addEventListener("pagehide", finish);',
        '  window.addEventListener("beforeunload", finish);',
        '  start();',
        '  frame.src = cfg.url;',
        '})();',
        ''
    ].join('\n');

    function indexHtml(opts){
        var config = {
            version: opts.version,
            origin: opts.origin,
            url: opts.origin + '/solo/?id=' + encodeURIComponent(opts.quizId) + '&scorm=1' + (opts.lang ? '&lang=' + encodeURIComponent(opts.lang) : ''),
            passPercent: PASS_PERCENT
        };
        var strings = opts.strings || {};
        // «<» escapat dins del JSON perquè el títol o la URL no puguen tancar l'script.
        var json = JSON.stringify(config).replace(/</g, '\\u003c');
        return '<!doctype html>\n<html lang="' + xmlEscape(opts.lang || 'ca') + '">\n<head>\n<meta charset="utf-8">\n' +
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
            '<title>' + xmlEscape(opts.title) + '</title>\n' +
            '<style>html,body{margin:0;height:100%;background:#0f162a;font-family:sans-serif}' +
            '#eduhoot-frame{border:0;width:100%;height:100%;display:block}' +
            '#eduhoot-notice{position:fixed;left:0;right:0;bottom:0;margin:0;padding:8px 12px;background:#fdbc4b;color:#1b1b1b;font-size:14px;text-align:center}' +
            '#eduhoot-notice a{color:#1b1b1b}</style>\n</head>\n<body>\n' +
            '<iframe id="eduhoot-frame" title="' + xmlEscape(opts.title) + '" allow="autoplay; fullscreen"></iframe>\n' +
            '<p id="eduhoot-notice" hidden>' + xmlEscape(strings.noLms || 'LMS not found: the grade will not be saved.') +
            ' <a href="' + xmlEscape(config.url) + '" target="_blank" rel="noopener">' + xmlEscape(strings.openNew || 'Open in a new tab') + '</a></p>\n' +
            '<script>window.EDUHOOT_SCORM = ' + json + ';</script>\n' +
            '<script src="eduhoot-scorm.js"></script>\n</body>\n</html>\n';
    }

    // opts: { quizId, title, origin, version: '1.2' | '2004', lang?, strings?: { noLms, openNew } }
    function buildFiles(opts){
        var version = opts.version === '2004' ? '2004' : '1.2';
        var full = { quizId: opts.quizId, title: opts.title || 'EduHoot', origin: String(opts.origin || '').replace(/\/+$/, ''),
            version: version, lang: opts.lang, strings: opts.strings };
        return [
            { name: 'imsmanifest.xml', data: version === '2004' ? manifest2004(full) : manifest12(full) },
            { name: 'index.html', data: indexHtml(full) },
            { name: 'eduhoot-scorm.js', data: WRAPPER_JS }
        ];
    }

    // ---- ZIP sense compressió («stored»), suficient per a uns pocs fitxers de text ----
    var crcTable = null;
    function crc32(bytes){
        if(!crcTable){
            crcTable = new Uint32Array(256);
            for(var n = 0; n < 256; n++){
                var c = n;
                for(var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
                crcTable[n] = c >>> 0;
            }
        }
        var crc = 0xFFFFFFFF;
        for(var i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
        return (crc ^ 0xFFFFFFFF) >>> 0;
    }

    function zip(files){
        var encoder = new TextEncoder();
        var now = new Date();
        var dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
        var dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
        var parts = [], central = [], offset = 0;
        files.forEach(function(file){
            var name = encoder.encode(file.name);
            var data = typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
            var crc = crc32(data);
            var local = new DataView(new ArrayBuffer(30));
            local.setUint32(0, 0x04034b50, true);
            local.setUint16(4, 20, true);
            local.setUint16(6, 0x0800, true); // noms en UTF-8
            local.setUint16(8, 0, true);      // sense compressió
            local.setUint16(10, dosTime, true);
            local.setUint16(12, dosDate, true);
            local.setUint32(14, crc, true);
            local.setUint32(18, data.length, true);
            local.setUint32(22, data.length, true);
            local.setUint16(26, name.length, true);
            local.setUint16(28, 0, true);
            parts.push(new Uint8Array(local.buffer), name, data);
            var head = new DataView(new ArrayBuffer(46));
            head.setUint32(0, 0x02014b50, true);
            head.setUint16(4, 20, true);
            head.setUint16(6, 20, true);
            head.setUint16(8, 0x0800, true);
            head.setUint16(10, 0, true);
            head.setUint16(12, dosTime, true);
            head.setUint16(14, dosDate, true);
            head.setUint32(16, crc, true);
            head.setUint32(20, data.length, true);
            head.setUint32(24, data.length, true);
            head.setUint16(28, name.length, true);
            head.setUint32(42, offset, true);
            central.push(new Uint8Array(head.buffer), name);
            offset += 30 + name.length + data.length;
        });
        var centralSize = central.reduce(function(sum, part){ return sum + part.length; }, 0);
        var end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true);
        end.setUint16(8, files.length, true);
        end.setUint16(10, files.length, true);
        end.setUint32(12, centralSize, true);
        end.setUint32(16, offset, true);
        var all = parts.concat(central, [new Uint8Array(end.buffer)]);
        var out = new Uint8Array(offset + centralSize + 22), pos = 0;
        all.forEach(function(part){ out.set(part, pos); pos += part.length; });
        return out;
    }

    function fileName(quizName, version){
        return slug(quizName) + '-scorm' + (version === '2004' ? '2004' : '12') + '.zip';
    }

    // Baixa el paquet des del navegador.
    function download(quiz, version, extra){
        extra = extra || {};
        var files = buildFiles({
            quizId: quiz.id, title: quiz.name, origin: extra.origin || root.location.origin,
            version: version, lang: extra.lang, strings: extra.strings
        });
        var blob = new Blob([zip(files)], { type: 'application/zip' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = fileName(quiz.name, version);
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function(){ URL.revokeObjectURL(url); }, 2000);
    }

    var api = { PASS_PERCENT: PASS_PERCENT, buildFiles: buildFiles, zip: zip, crc32: crc32, fileName: fileName, slug: slug, download: download };
    if(typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.EduhootScorm = api;
})(typeof window !== 'undefined' ? window : globalThis);
