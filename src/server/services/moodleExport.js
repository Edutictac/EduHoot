const { splitAcceptedAnswers, parseLenientNumber, parseMatchingPairs } = require('../questionUtils');
const { ORDER_GRADING } = require('./orderQuestion');

function escapeHtmlText(value = '') {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttrValue(value = '') {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function wrapCdata(value = '') {
  const str = String(value || '');
  const safe = str.replace(/]]>/g, ']]]]><![CDATA[>');
  return `<![CDATA[${safe}]]>`;
}

function buildQuestionHtml(question) {
  const parts = [];
  const text = (question.question || '').trim();
  if (text) {
    parts.push(`<p>${escapeHtmlText(text)}</p>`);
  }
  if (question.image) {
    parts.push(`<p><img src="${escapeAttrValue(question.image)}" alt=""/></p>`);
  }
  if (question.video) {
    parts.push(
      `<p><video controls="controls" preload="metadata" src="${escapeAttrValue(
        question.video
      )}"></video></p>`
    );
  }
  return parts.join('');
}

function quizToMoodleXml(quiz) {
  const title = (quiz.name || 'EduHoot quiz').trim() || 'EduHoot quiz';
  const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<quiz>'];

  function normalizeCorrectAnswersForExport(question, maxAnswerIndex) {
    const limit = Math.max(1, parseInt(maxAnswerIndex, 10) || 4);
    const list = Array.isArray(question && question.correctAnswers) && question.correctAnswers.length
      ? question.correctAnswers.slice()
      : (typeof question?.correct !== 'undefined' ? [question.correct] : []);
    const seen = new Set();
    const out = [];
    list.forEach((v) => {
      let num = parseInt(v, 10);
      if (!Number.isFinite(num)) return;
      num = Math.max(1, Math.min(limit, num));
      if (seen.has(num)) return;
      seen.add(num);
      out.push(num);
    });
    if (!out.length) out.push(1);
    out.sort((a, b) => a - b);
    return out;
  }

  function getNonEmptyAnswersForExport(question, maxCount) {
    const raw = Array.isArray(question && question.answers) ? question.answers.slice(0, maxCount) : [];
    while (raw.length < maxCount) raw.push('');
    const out = [];
    raw.forEach((text, idx) => {
      const clean = (text || '').toString().trim();
      if (!clean) return;
      out.push({ index: idx + 1, text: clean });
    });
    return out;
  }

  function getTfFallbackAnswers() {
    return ['Verdadero', 'Falso'];
  }

  questions.forEach((question, index) => {
    const qType = (question && question.type) ? String(question.type) : 'quiz';
    // Las encuestas no tienen respuesta correcta: se exportan como opción múltiple sin puntuación (nota 0 y todas las opciones a 0).
    const isPoll = qType === 'poll';
    const nameText = `${title} pregunta ${index + 1}`;
    const html = buildQuestionHtml(question) || `<p>${escapeHtmlText((question && question.question) || '')}</p>`;

    if (qType === 'short-answer') {
      lines.push('  <question type="shortanswer">');
      lines.push(`    <name><text>${wrapCdata(nameText)}</text></name>`);
      lines.push('    <questiontext format="html">');
      lines.push(`      <text>${wrapCdata(html)}</text>`);
      lines.push('    </questiontext>');
      lines.push('    <defaultgrade>1</defaultgrade>');
      lines.push('    <penalty>0.0</penalty>');
      lines.push('    <hidden>0</hidden>');
      // Moodle: 0 = no distinguir mayúsculas/minúsculas.
      lines.push('    <usecase>0</usecase>');

      const accepted = Array.isArray(question.acceptedAnswers)
        ? question.acceptedAnswers
        : splitAcceptedAnswers(question.texto || question.correctText || question.correcta || question.correct);

      const safe = accepted.length ? accepted : [''];
      safe.forEach((ans) => {
        lines.push('    <answer fraction="100" format="html">');
        lines.push(`      <text>${wrapCdata(escapeHtmlText(ans || ''))}</text>`);
        lines.push('      <feedback><text><![CDATA[]]></text></feedback>');
        lines.push('    </answer>');
      });
      lines.push('  </question>');
      return;
    }

    // Ordenar (tipus «ordering» del plugin de Moodle): les respostes en ordre correcte, amb la posició com a fracció.
    if (qType === 'order') {
      const items = (Array.isArray(question.items) ? question.items : [])
        .map((v) => (v === null || v === undefined ? '' : String(v).trim()))
        .filter(Boolean);
      const gradingName = Object.keys(ORDER_GRADING).find((k) => ORDER_GRADING[k] === Number(question.orderGrading)) || 'ABSOLUTE_POSITION';
      lines.push('  <question type="ordering">');
      lines.push(`    <name><text>${wrapCdata(nameText)}</text></name>`);
      lines.push('    <questiontext format="html">');
      lines.push(`      <text>${wrapCdata(html)}</text>`);
      lines.push('    </questiontext>');
      lines.push('    <generalfeedback format="html"><text></text></generalfeedback>');
      lines.push('    <defaultgrade>1.0000000</defaultgrade>');
      lines.push('    <penalty>0.3333333</penalty>');
      lines.push('    <hidden>0</hidden>');
      lines.push(`    <layouttype>${question.layout === 'horizontal' ? 'HORIZONTAL' : 'VERTICAL'}</layouttype>`);
      lines.push('    <selecttype>ALL</selecttype>');
      lines.push('    <selectcount>2</selectcount>');
      lines.push(`    <gradingtype>${gradingName}</gradingtype>`);
      lines.push('    <showgrading>SHOW</showgrading>');
      lines.push('    <numberingstyle>none</numberingstyle>');
      lines.push('    <shownumcorrect>1</shownumcorrect>');
      items.forEach((item, i) => {
        lines.push(`    <answer fraction="${i + 1}" format="moodle_auto_format">`);
        lines.push(`      <text>${escapeHtmlText(item)}</text>`);
        lines.push('    </answer>');
      });
      lines.push('  </question>');
      return;
    }

    // Correspondencia: una <subquestion> por pareja; la impostora, con el texto vacío.
    if (qType === 'matching') {
      lines.push('  <question type="matching">');
      lines.push(`    <name><text>${wrapCdata(nameText)}</text></name>`);
      lines.push('    <questiontext format="html">');
      lines.push(`      <text>${wrapCdata(html)}</text>`);
      lines.push('    </questiontext>');
      lines.push('    <defaultgrade>1</defaultgrade>');
      lines.push('    <penalty>0.0</penalty>');
      lines.push('    <hidden>0</hidden>');
      lines.push('    <shuffleanswers>true</shuffleanswers>');
      parseMatchingPairs(question.pairs || []).forEach((pair) => {
        const left = pair.left ? `<p>${escapeHtmlText(pair.left)}</p>` : '';
        lines.push('    <subquestion format="html">');
        lines.push(`      <text>${wrapCdata(left)}</text>`);
        lines.push(`      <answer><text>${wrapCdata(pair.right)}</text></answer>`);
        lines.push('    </subquestion>');
      });
      lines.push('  </question>');
      return;
    }

    if (qType === 'numeric') {
      lines.push('  <question type="numerical">');
      lines.push(`    <name><text>${wrapCdata(nameText)}</text></name>`);
      lines.push('    <questiontext format="html">');
      lines.push(`      <text>${wrapCdata(html)}</text>`);
      lines.push('    </questiontext>');
      lines.push('    <defaultgrade>1</defaultgrade>');
      lines.push('    <penalty>0.0</penalty>');
      lines.push('    <hidden>0</hidden>');

      const n = parseLenientNumber(question.numericAnswer ?? question.numero ?? question.correcta ?? question.correct);
      const t = parseLenientNumber(question.tolerance ?? question.tolerancia ?? question.numericTolerance);
      const tol = t === null ? 0 : t;
      lines.push('    <answer fraction="100" format="html">');
      lines.push(`      <text>${wrapCdata(escapeHtmlText(n === null ? '' : String(n)))}</text>`);
      lines.push(`      <tolerance>${wrapCdata(escapeHtmlText(String(tol)))}</tolerance>`);
      lines.push('      <feedback><text><![CDATA[]]></text></feedback>');
      lines.push('    </answer>');
      lines.push('  </question>');
      return;
    }

    if (qType === 'true-false') {
      lines.push('  <question type="truefalse">');
      lines.push(`    <name><text>${wrapCdata(nameText)}</text></name>`);
      lines.push('    <questiontext format="html">');
      lines.push(`      <text>${wrapCdata(html)}</text>`);
      lines.push('    </questiontext>');
      lines.push('    <defaultgrade>1</defaultgrade>');
      lines.push('    <penalty>0.0</penalty>');
      lines.push('    <hidden>0</hidden>');

      // Moodle identifica la respuesta por el texto «true» / «false» (no por el de la interfaz) y ya lo traduce al mostrarlo.
      const trueLabel = 'true';
      const falseLabel = 'false';
      const tfCorrect = normalizeCorrectAnswersForExport(question, 2);
      const correctIsTrue = tfCorrect[0] === 1;

      lines.push(`    <answer fraction="${correctIsTrue ? '100' : '0'}" format="html">`);
      lines.push(`      <text>${wrapCdata(escapeHtmlText(trueLabel))}</text>`);
      lines.push('      <feedback><text><![CDATA[]]></text></feedback>');
      lines.push('    </answer>');
      lines.push(`    <answer fraction="${correctIsTrue ? '0' : '100'}" format="html">`);
      lines.push(`      <text>${wrapCdata(escapeHtmlText(falseLabel))}</text>`);
      lines.push('      <feedback><text><![CDATA[]]></text></feedback>');
      lines.push('    </answer>');
      lines.push('  </question>');
      return;
    }

    // Por defecto: multichoice (single o multiple)
    const isMultiple = qType === 'multiple';
    lines.push('  <question type="multichoice">');
    lines.push(`    <name><text>${wrapCdata(nameText)}</text></name>`);
    lines.push('    <questiontext format="html">');
    lines.push(`      <text>${wrapCdata(html)}</text>`);
    lines.push('    </questiontext>');
    lines.push(`    <defaultgrade>${isPoll ? '0' : '1'}</defaultgrade>`);
    lines.push('    <penalty>0.0</penalty>');
    lines.push('    <hidden>0</hidden>');
    lines.push(`    <single>${isMultiple ? 'false' : 'true'}</single>`);
    lines.push('    <shuffleanswers>true</shuffleanswers>');
    lines.push('    <answernumbering>abc</answernumbering>');

    let answerItems = getNonEmptyAnswersForExport(question, 4);
    if (answerItems.length < 2) {
      const fallback = getTfFallbackAnswers();
      answerItems = [
        { index: 1, text: fallback[0] },
        { index: 2, text: fallback[1] }
      ];
    }

    const correctAnswers = isPoll ? [] : normalizeCorrectAnswersForExport(question, 4);
    let correctMap = {};
    correctAnswers.forEach((n) => { correctMap[n] = true; });
    const anyCorrectVisible = answerItems.some((it) => !!correctMap[it.index]);
    if (!anyCorrectVisible && !isPoll) {
      correctMap = {};
      correctMap[answerItems[0].index] = true;
    }

    let correctCount = answerItems.reduce((acc, it) => acc + (correctMap[it.index] ? 1 : 0), 0);
    if (correctCount <= 0) correctCount = 1;
    const perCorrect = isMultiple ? (100 / correctCount) : 100;

    answerItems.forEach((item) => {
      const fraction = !isPoll && correctMap[item.index] ? perCorrect : 0;
      const fractionStr = (Math.round(fraction * 100000) / 100000).toString();
      lines.push(`    <answer fraction="${fractionStr}" format="html">`);
      lines.push(`      <text>${wrapCdata(escapeHtmlText(item.text || ''))}</text>`);
      lines.push('      <feedback><text><![CDATA[]]></text></feedback>');
      lines.push('    </answer>');
    });
    lines.push('  </question>');
  });

  lines.push('</quiz>');
  return lines.join('\n');
}

module.exports = {
  quizToMoodleXml
};
