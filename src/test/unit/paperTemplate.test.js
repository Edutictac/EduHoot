const { test } = require('node:test');
const assert = require('node:assert/strict');
const paper = require('../../public/js/create-paper');

const quiz = { questions: [
    { type: 'quiz', question: 'Q1', answers: ['a', 'b', '', 'd'], correct: 1 },
    { type: 'poll', question: 'Enquesta', answers: ['x', 'y'] },
    { type: 'true-false', question: 'Q3', answers: ['Cert', 'Fals'] },
    { type: 'short-answer', question: 'Q4', acceptedAnswers: ['x'] },
    { type: 'multiple', question: 'Q5', answers: ['1', '2', '3'], correctAnswers: [1, 2] },
    { type: 'order', question: 'Q6', items: ['a', 'b', ' '] },
    { type: 'matching', question: 'Q7', pairs: [{ left: 'l', right: 'r' }, { left: '', right: 'z' }] }
] };
const helpers = { tfLabels: q => q.answers, orderLines: () => ['A) b', 'B) a'], matchingLines: () => ['1. l', 'A) r'] };

test('les opcions es normalitzen i el paper en blanc obliga a mostrar el text', () => {
    const o = paper.normalizeOptions({ order: 'x', marking: 'zzz', images: 0, optionText: false });
    assert.equal(o.order, 'quiz');
    assert.equal(o.marking, 'letter');
    assert.equal(o.images, false);
    assert.equal(paper.normalizeOptions({ marking: 'blank', optionText: false }).optionText, true);
});

test('les enquestes s\'exclouen i l\'ordre del quiz es manté', () => {
    const list = paper.selectQuestions(quiz, paper.normalizeOptions({}));
    assert.equal(list.length, 6);
    assert.deepEqual(list.map(q => q.question), ['Q1', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7']);
});

test('l\'ordre aleatori és una permutació i usa el generador donat', () => {
    const o = paper.normalizeOptions({ order: 'random' });
    const list = paper.selectQuestions(quiz, o, () => 0);
    assert.deepEqual(list.map(q => q.question).sort(), ['Q1', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7']);
    assert.notEqual(list[0].question, 'Q1');
});

test('cada pregunta té les opcions que té (sense buides, vertader/fals en dues)', () => {
    const models = paper.buildModels(quiz, paper.normalizeOptions({}), helpers);
    assert.deepEqual(models[0].options.map(o => o.label), ['A', 'B', 'D']);
    assert.equal(models[1].options.length, 2);
    assert.equal(models[2].kind, 'line');
    assert.equal(models[3].multiple, true);
    assert.equal(models[4].kind, 'order');
    assert.equal(models[4].slots, 2);
    assert.equal(models[5].slots, 1);
});

test('sense enunciat ni imatges el model no els porta', () => {
    const withImg = { questions: [{ type: 'quiz', question: 'T', answers: ['a', 'b'], image: 'u.png' }] };
    const on = paper.buildModels(withImg, paper.normalizeOptions({}), helpers)[0];
    const off = paper.buildModels(withImg, paper.normalizeOptions({ statement: false, images: false }), helpers)[0];
    assert.equal(on.text, 'T'); assert.equal(on.image, 'u.png');
    assert.equal(off.text, ''); assert.equal(off.image, '');
});

test('els textos del PDF cauen a l\'anglés si l\'idioma no és llatí', () => {
    assert.equal(paper.pdfText('bg').name, 'Name');
    assert.equal(paper.pdfText('ar').name, 'Name');
    assert.equal(paper.pdfText('va').name, 'Nom');
    assert.equal(paper.pdfText('es-ES').name, 'Nombre');
});

// Doc mínim que registra el que es dibuixa (sense jsPDF).
function fakeDoc(){
    const calls = []; let pages = 1;
    const rec = n => (...a) => { calls.push([n, ...a]); };
    return { calls, internal: { pageSize: { getWidth: () => 595, getHeight: () => 842 } },
        setFont: rec('font'), setFontSize: rec('size'), setTextColor: rec('tc'), setDrawColor: rec('dc'), setFillColor: rec('fc'), setLineWidth: rec('lw'),
        splitTextToSize: (t, w) => String(t).length ? [String(t)] : [], text: rec('text'), line: rec('line'), rect: rec('rect'), circle: rec('circle'), triangle: rec('tri'), lines: rec('lines'),
        addImage: rec('img'), addPage(){ pages++; }, getNumberOfPages: () => pages, setPage: rec('page') };
}

test('la maquetació passa de pàgina i numera els peus', async () => {
    const many = { name: 'Gran', questions: Array.from({ length: 40 }, (_, i) => ({ type: 'quiz', question: 'P' + i, answers: ['a', 'b', 'c', 'd'] })) };
    const o = paper.normalizeOptions({ marking: 'shape' });
    const doc = fakeDoc();
    const pages = await paper.renderTemplate(doc, many, paper.buildModels(many, o, helpers), o, 'es', null);
    assert.ok(pages > 1);
    assert.ok(doc.calls.some(c => c[0] === 'text' && /Página 1 de/.test(c[1])));
    assert.ok(doc.calls.some(c => c[0] === 'tri'));
    assert.ok(doc.calls.some(c => c[0] === 'circle'));
});
