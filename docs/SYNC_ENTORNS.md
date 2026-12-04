# Sincronitzar Stage ↔ producció

Pantalla d'administració `/admin/sync` per a portar qüestionaris, partides i
deures d'un entorn a un altre amb un paquet descarregable (`.json`). Funciona
en els dos sentits i no connecta les bases de dades.

## Contingut

- [Passos](#passos)
- [Què fa en importar](#què-fa-en-importar)
- [Imatges](#imatges)
- [Dades de l'alumnat](#dades-de-lalumnat)
- [Límits](#límits)

## Passos

1. En l'entorn d'origen: **Exportar**. Tria pestanya (Qüestionaris, Partides, Deures),
   busca, marca i baixa el paquet. Una partida o un deure arrossega el seu qüestionari.
2. En l'entorn de destí: **Importar**. Puja el paquet i pitja **Previsualitzar**
   (no escriu res): cada element apareix com a *Nou* o *Ja existeix*, amb avisos.
3. Tria l'acció de cada element: Ometre, Sobreescriure o Crear còpia.
4. Escriu el nom de l'entorn de destí (`dev`, `stage` o `prod`) per a confirmar i pitja **Importar**.

Només admin. Queda un esdeveniment `sync-import` als logs (qui, d'on, quants).

## Què fa en importar

- **Propietari**: s'ajunta per **correu**. Si no té compte en el destí, tries
  assignar-ho a l'admin que importa o ometre l'element.
- **Ja existeix**: es reconeix pel `syncOrigin` (si ja es va importar abans) o,
  si no, per nom i propietari (qüestionari), qüestionari i data de fi (partida)
  o títol i data límit (deure). Per defecte s'omet; reimportar no duplica.
- **Ids**: els qüestionaris reben un id nou i es remapegen `quizId` de partides i deures.
  El codi d'un deure es conserva si està lliure; si no, se'n genera un altre.
- **Partides**: només les acabades (les en curs no s'exporten). L'historial caduca
  als 90 dies; la previsualització avisa si ja n'hauria caducat.

## Imatges

- Sense marcar «Incloure les imatges»: les rutes `/uploads/...` es converteixen en
  URL completa de l'entorn d'origen (`PUBLIC_BASE_URL`/`BASE_URL`, o l'adreça de la
  petició). Pesa poc, però només es veuen mentre l'origen estiga accessible.
- Marcada: les imatges de `quiz-images` van dins del paquet (base64) i es copien al
  destí. No se sobreescriu cap fitxer existent. Només png, jpg, gif, webp i avif.

## Dades de l'alumnat

Per defecte els noms s'ofusquen (`Alumno 01…`) en l'informe de les partides, les
icones i els intents dels deures, i els codis de recuperació queden inservibles.
Es pot desmarcar «Ofuscar» per a copiar tal qual.

## Límits

- Paquet de fins a 50 MB; 8 MB per imatge.
- El qüestionari d'origen sense `syncOrigin` es reconeix només per nom i propietari.
- Codi: `src/server/services/sync.js` i `src/server/routes/adminSync.js`.
  Pla i decisions: `eduhoot-local-context/.local/SYNC_HOWTO.md`.
