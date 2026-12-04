# Passar quizzes d'Stage a producció

Guia per a copiar quizzes d'Stage a producció quan vulgues. El script
`src/scripts/convert-stage-quizzes.js` prepara el fitxer; la importació es fa
amb les eines d'administració que ja hi ha. El script només llig i escriu fitxers:
no toca cap base de dades.

Per a triar també partides i deures, o anar de producció a Stage, vore
[SYNC_ENTORNS.md](SYNC_ENTORNS.md) (pantalla `/admin/sync`).

## Contingut

- [Abans de començar](#abans-de-començar)
- [Passos](#passos)
- [Tornar arrere](#tornar-arrere)
- [Opcions del script](#opcions-del-script)
- [Què no es copia](#què-no-es-copia)

## Abans de començar

- Cal ser **admin** en Stage i en producció.
- Producció ha de tindre la versió que **conserva idioma, llicència i descripció**
  en importar. Si no, esta informació es perd. Comprova que `/api/version` de
  producció és igual o posterior a la versió que incloga eixe canvi.
- Per què no es pot importar directament: els ids dels quizzes són números per
  entorn (1, 2, 3…) i els d'Stage trepitjarien els de producció; els ids d'usuari
  també són de cada entorn. El script resol les dos coses.

## Passos

1. **Còpia de producció.** En producció: Preferències → bloc d'administració →
   «Exportar tots». Guarda-ho com `prod.json`. Servix per a no
   duplicar i per a tornar arrere.
2. **Exportació d'Stage.** El mateix en Stage: `stage.json`.
3. **Propietaris** (només si cal). El script busca el propietari de cada quiz pel
   **correu**, entre els quizzes que ja té en producció. Si algú no en té cap, el
   quiz s'omet. Per a incloure'l, crea `owners.json` amb el seu id de producció
   (eixa persona obri producció i visita `/api/auth/me`; l'`id` que ix):

   ```json
   { "docent@exemple.es": { "id": "6a1b2c3d4e5f60718293a4b5", "nickname": "" } }
   ```

4. **Prova** (no escriu res; mostra l'informe):

   ```bash
   cd src
   node scripts/convert-stage-quizzes.js --stage stage.json --prod prod.json
   ```

   Cada línia diu si el quiz s'inclou (`52 -> 146`: id d'Stage i id nou) o s'omet i
   per què. S'ometen els de prova (`devSeedKey`), els que ja són en producció i els
   de propietaris sense compte.
5. **Genera el fitxer.** Afig `--out`:

   ```bash
   node scripts/convert-stage-quizzes.js --stage stage.json --prod prod.json \
     [--owners owners.json] [--owner correu1,correu2] [--only 52,53] --out per-importar.json
   ```

   També escriu `per-importar.mapa-ids.json` (id d'Stage → id de producció).
6. **Imatges pujades.** L'informe acaba amb els fitxers de `/uploads/quiz-images/`
   que citen els quizzes. Les imatges en línia i les de fora (URL) no cal tocar-les;
   estes cal copiar-les del servidor d'Stage al de producció, amb el mateix nom:

   ```bash
   docker cp eduhoot-stage:/app/public/uploads/quiz-images/<fitxer> .
   docker cp <fitxer> <contenidor-de-producció>:/app/public/uploads/quiz-images/
   ```

   Comprova els noms dels contenidors amb `docker ps`. En producció, la carpeta
   d'`uploads` és `/opt/eduhoot/src/public/uploads` (la mateixa que copia
   `ops/production/eduhoot-update.sh`).
7. **Importa en producció.** Preferències → bloc d'administració → «Importar»,
   triant `per-importar.json` i **sense** marcar «Reemplaçar tot». Els ids són
   nous, així que no trepitja res.
8. **Comprova.** En producció: que apareixen a la biblioteca, que cada docent els
   veu com a seus i pot editar-los, que tenen idioma i llicència, i que les imatges
   es veuen.

## Tornar arrere

- Per a **llevar els quizzes nous**: esborra'ls des de la biblioteca (els ids nous són
  els valors de `per-importar.mapa-ids.json`).
- Per a **restaurar l'estat anterior** de tot: importa `prod.json` amb «Reemplaçar tot»
  (demana confirmació; esborra tot i el torna a carregar). Només si cal de veres.

## Opcions del script

| Opció | Efecte |
|---|---|
| `--owners FITXER` | Propietaris que no tenen quizzes en producció (correu → id). |
| `--owner CORREUS` | Només els quizzes d'estos correus. |
| `--only IDS` | Només estos ids d'Stage. |
| `--unmapped anon` | Un propietari sense compte queda com a anònim, en lloc d'omés. |
| `--visibility private\|unlisted\|public` | Força la visibilitat de tots. |
| `--include-seed` | Inclou els quizzes de prova (no és el normal). |
| `--keep-stats` | Conserva les estadístiques; per defecte es posen a zero. |

## Què no es copia

- Les estadístiques de joc (es posen a zero) i les valoracions.
- Els deures i les partides d'Stage; els enllaços que apunten a ids d'Stage deixen
  de valdre (usa `mapa-ids.json` per a trobar l'equivalent).
- L'ordre i els ids originals: en producció tenen ids nous.
