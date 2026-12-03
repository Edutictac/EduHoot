const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Red de seguridad per a passar /join.html a Vue: fixa el comportament de
// join.js (modal del PIN, icones, nom, identitat d'alumne i enviament).

async function mockBackend(page, options = {}) {
    const calls = { pins: [], student: [], names: [] };
    await page.addInitScript(() => { localStorage.setItem('lang', 'es'); });
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/player/?*', route => route.fulfill({ contentType: 'text/html', body: '<p>lobby</p>' }));
    await page.route('**/api/**', async route => {
        const request = route.request();
        const { pathname } = new URL(request.url());
        let m = pathname.match(/^\/api\/validate-pin\/(.+)$/);
        if (m) {
            calls.pins.push(decodeURIComponent(m[1]));
            return route.fulfill({ json: { valid: (options.validPins || ['12345']).includes(decodeURIComponent(m[1])), ...(options.rules || {}) } });
        }
        if (pathname === '/api/validate-name') {
            const q = new URL(request.url()).searchParams;
            calls.names.push(q.get('pin') + ':' + q.get('name'));
            if (options.nameCheckFails) return route.abort();
            return route.fulfill({ json: { available: !(options.takenNames || []).includes(q.get('name')) } });
        }
        if (pathname === '/api/player-auth/config') return route.fulfill({ json: options.studentAuth || { enabled: false, required: false } });
        if (pathname === '/api/player-auth/student') {
            calls.student.push(request.postDataJSON());
            const result = options.studentResult || { status: 401, json: { error: 'Credencials dolentes' } };
            return route.fulfill(result);
        }
        return route.fulfill({ json: {} });
    });
    return calls;
}

async function openJoin(page, query, options) {
    const calls = await mockBackend(page, options);
    await page.goto('/join.html' + (query || ''));
    await page.waitForLoadState('load');
    return calls;
}

function submittedParams(page) {
    return Object.fromEntries(new URL(page.url()).searchParams);
}

test('sin PIN en la URL muestra el modal y el botón Entrar está desactivado', async ({ page }) => {
    await openJoin(page);
    await expect(page.locator('#pinModal')).toBeVisible();
    await expect(page.locator('#pinModal h2')).toHaveText('Ingresa el PIN del juego');
    await expect(page.locator('body')).toHaveClass(/modal-open/);
    await expect(page.locator('#pinModalInput')).toBeFocused();
    await expect(page.locator('#joinButton')).toBeDisabled();
    await expect(page.locator('#joinButton')).toHaveText('Entrar');
    await expect(page.locator('#pin-display')).toBeHidden();
    // El primer icono queda elegido de entrada.
    await expect(page.locator('#icon')).toHaveValue('🦊');
    await expect(page.locator('#icon-preview')).toHaveText('🦊');
    await expect(page.locator('#icon-picker button.selected')).toHaveCount(1);
});

test('un PIN incorrecto muestra el error y deja el modal abierto', async ({ page }) => {
    const calls = await openJoin(page);
    await page.locator('#pinModalInput').fill('999');
    await page.locator('#pinModalSubmit').click();
    await expect(page.locator('#pinModalError')).toHaveText('PIN incorrecto. Intenta de nuevo.');
    await expect(page.locator('#pinModal')).toBeVisible();
    await expect(page.locator('#pinModalSubmit')).toBeEnabled();
    expect(calls.pins).toEqual(['999']);
});

test('enviar el modal sin PIN muestra el error sin llamar al servidor', async ({ page }) => {
    const calls = await openJoin(page);
    await page.locator('#pinModalSubmit').click();
    await expect(page.locator('#pinModalError')).toHaveText('PIN incorrecto. Intenta de nuevo.');
    expect(calls.pins).toEqual([]);
});

test('un PIN correcto cierra el modal, enseña el PIN y pasa el foco al nombre', async ({ page }) => {
    await openJoin(page);
    await page.locator('#pinModalInput').fill('12345');
    await page.locator('#pinModalInput').press('Enter');
    await expect(page.locator('#pinModal')).toBeHidden();
    await expect(page.locator('body')).not.toHaveClass(/modal-open/);
    await expect(page.locator('#pin-display')).toBeVisible();
    await expect(page.locator('#pin-display-value')).toHaveText('12345');
    await expect(page.locator('#pin')).toHaveValue('12345');
    await expect(page.locator('#joinButton')).toBeEnabled();
    await expect(page.locator('#name')).toBeFocused();
});

test('con ?pin= valida el PIN solo al cargar', async ({ page }) => {
    const calls = await openJoin(page, '?pin=12345');
    await expect(page.locator('#pin-display-value')).toHaveText('12345');
    await expect(page.locator('#pinModal')).toBeHidden();
    expect(calls.pins).toEqual(['12345']);
    await expect(page.locator('#pinModalInput')).toHaveValue('12345');
});

test('elegir un icono cambia la selección y la vista previa', async ({ page }) => {
    await openJoin(page, '?pin=12345');
    await page.locator('#icon-picker button[data-icon="🐼"]').click();
    await expect(page.locator('#icon')).toHaveValue('🐼');
    await expect(page.locator('#icon-preview')).toHaveText('🐼');
    await expect(page.locator('#icon-picker button.selected')).toHaveText('🐼');
    await expect(page.locator('#icon-picker button.selected')).toHaveCount(1);
});

test('el nombre admite letras, números y . - _ : quita espacios y otros símbolos al escribir', async ({ page }) => {
    await openJoin(page, '?pin=12345');
    await page.locator('#name').pressSequentially('Ana Mar!a_9.x-');
    await expect(page.locator('#name')).toHaveValue('AnaMara_9.x-');
});

test('el nombre no puede empezar por . ni - (sí por _ o número) y se explica bajo el campo', async ({ page }) => {
    await openJoin(page, '?pin=12345');
    await page.locator('#name').pressSequentially('.-_1ana');
    await expect(page.locator('#name')).toHaveValue('_1ana');
    await expect(page.locator('#join-name-rules')).toContainText('Al principio solo puede ir _');
});

test('sin nombre no envía, deja el foco en el nombre y avisa de la regla', async ({ page }) => {
    await openJoin(page, '?pin=12345');
    await page.locator('#name').fill('');
    await page.locator('#joinButton').click();
    await expect(page.locator('#name')).toBeFocused();
    await expect(page.locator('#join-name-error')).toHaveText('Usa de 3 a 20 caracteres, sin espacios y sin empezar por . ni -');
    expect(page.url()).toContain('/join.html');
});

test('un nombre de menos de 3 caracteres no envía', async ({ page }) => {
    await openJoin(page, '?pin=12345');
    await page.locator('#name').fill('Al');
    await page.locator('#joinButton').click();
    await expect(page.locator('#join-name-error')).toHaveText('Usa de 3 a 20 caracteres, sin espacios y sin empezar por . ni -');
    expect(page.url()).toContain('/join.html');
});

test('al entrar va a /player/ con PIN, icono, nombre limpio y un token que se reutiliza', async ({ page }) => {
    await openJoin(page, '?pin=12345');
    await page.locator('#icon-picker button[data-icon="🐸"]').first().click();
    await page.locator('#name').fill('AnaMaria');
    await page.locator('#joinButton').click();
    await page.waitForURL('**/player/?*');
    const first = submittedParams(page);
    expect(first).toEqual(expect.objectContaining({ pin: '12345', icon: '🐸', name: 'AnaMaria', studentJoinToken: '' }));
    expect(first.token).toMatch(/^[0-9a-f]{32}$/);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('playerTokens')));
    expect(stored['12345:AnaMaria']).toBe(first.token);

    await page.goto('/join.html?pin=12345');
    await page.locator('#name').fill('AnaMaria');
    await page.locator('#joinButton').click();
    await page.waitForURL('**/player/?*');
    expect(submittedParams(page).token).toBe(first.token);
});

test('sin identidad de alumno activada no se ven sus campos', async ({ page }) => {
    await openJoin(page, '?pin=12345');
    await expect(page.locator('#student-auth-fields')).toBeHidden();
    await expect(page.locator('#name')).toBeVisible();
});

test('identidad opcional: normaliza código y PIN, y un error del servidor se muestra', async ({ page }) => {
    const calls = await openJoin(page, '?pin=12345', { studentAuth: { enabled: true, required: false } });
    await expect(page.locator('#student-auth-fields')).toBeVisible();
    await expect(page.locator('#student-auth-fields .student-auth__intro')).toHaveText('O entra con tu identidad EduTicTac');
    await expect(page.locator('#name')).toBeVisible();
    await page.locator('#student-code').pressSequentially('a-b9z');
    await expect(page.locator('#student-code')).toHaveValue('AB9');
    await page.locator('#student-pin').pressSequentially('12a34');
    await expect(page.locator('#student-pin')).toHaveValue('1234');
    await page.locator('#joinButton').click();
    await expect(page.locator('#student-auth-status')).toHaveText('Credencials dolentes');
    await expect(page.locator('#student-pin')).toBeFocused();
    expect(calls.student).toEqual([{ public_code: 'AB9', pin: '1234' }]);
    expect(page.url()).toContain('/join.html');
});

test('identidad obligatoria: oculta el nombre, pide código y PIN y entra con el token del alumno', async ({ page }) => {
    const calls = await openJoin(page, '?pin=12345', {
        studentAuth: { enabled: true, required: true },
        studentResult: { json: { join_token: 'jt-1', display_name: 'abc', public_code: 'ABC', avatar_icon: '🦉' } }
    });
    await expect(page.locator('#student-auth-fields')).toBeVisible();
    await expect(page.locator('#name')).toBeHidden();
    await expect(page.locator('#student-code')).toHaveAttribute('required', '');
    await expect(page.locator('#student-pin')).toHaveAttribute('required', '');

    await page.locator('#student-code').fill('ABC');
    await page.locator('#student-pin').fill('1234');
    await page.locator('#joinButton').click();
    await page.waitForURL('**/player/?*');
    expect(calls.student).toEqual([{ public_code: 'ABC', pin: '1234' }]);
    expect(submittedParams(page)).toEqual(expect.objectContaining({ pin: '12345', name: 'ABC', icon: '🦉', studentJoinToken: 'jt-1' }));
});

test('con código pero sin PIN personal muestra «Introduce el código y el PIN.»', async ({ page }) => {
    const calls = await openJoin(page, '?pin=12345', { studentAuth: { enabled: true, required: false } });
    await page.locator('#name').fill('Ana');
    await page.locator('#student-code').fill('ABC');
    await page.locator('#joinButton').click();
    await expect(page.locator('#student-auth-status')).toHaveText('Introduce el código y el PIN.');
    expect(calls.student).toEqual([]);
    expect(page.url()).toContain('/join.html');
});

test('con ?pin= incorrecto el modal sigue abierto con el error', async ({ page }) => {
    await openJoin(page, '?pin=777');
    await expect(page.locator('#pinModalError')).toHaveText('PIN incorrecto. Intenta de nuevo.');
    await expect(page.locator('#pinModal')).toBeVisible();
    await expect(page.locator('#joinButton')).toBeDisabled();
});

// Issue #28: no es pot entrar amb un nom que ja està en la partida.
test('si el nombre ya está en uso avisa, no entra y el aviso se borra al cambiarlo', async ({ page }) => {
    const calls = await openJoin(page, '?pin=12345', { takenNames: ['Ana'] });
    await page.locator('#name').fill('Ana');
    await page.locator('#joinButton').click();
    await expect(page.locator('#join-name-error')).toHaveText('Ese nombre ya está en uso en esta partida. Elige otro.');
    await expect(page.locator('#name')).toBeFocused();
    expect(page.url()).toContain('/join.html');
    expect(calls.names).toEqual(['12345:Ana']);
    await page.locator('#name').pressSequentially('2');
    await expect(page.locator('#join-name-error')).toBeHidden();
    await page.locator('#joinButton').click();
    await page.waitForURL('**/player/?*');
    expect(submittedParams(page).name).toBe('Ana2');
});

test('al volver de la sala de espera con ?nameTaken=1 enseña el aviso', async ({ page }) => {
    await openJoin(page, '?pin=12345&nameTaken=1');
    await expect(page.locator('#pin-display-value')).toHaveText('12345');
    await expect(page.locator('#join-name-error')).toHaveText('Ese nombre ya está en uso en esta partida. Elige otro.');
});

test('si la comprobación del nombre falla, entra igual (el servidor también lo comprueba)', async ({ page }) => {
    await openJoin(page, '?pin=12345', { nameCheckFails: true });
    await page.locator('#name').fill('Ana');
    await page.locator('#joinButton').click();
    await page.waitForURL('**/player/?*');
});

test('las reglas de nombres del lobby se actualizan con la pantalla ya abierta', async ({ page }) => {
    const rules = {};
    await openJoin(page, '?pin=12345', { rules });
    await expect(page.locator('#join-name-rules')).toContainText('letras, números y . - _');
    await page.locator('#name').pressSequentially('ana_1');
    await expect(page.locator('#name')).toHaveValue('ana_1');
    // El anfitrión marca «Sin símbolos» en el lobby.
    rules.restrictSymbols = true;
    await expect(page.locator('#join-name-rules')).toContainText('sin espacios ni símbolos', { timeout: 8000 });
    await expect(page.locator('#join-name-rules')).not.toContainText('. - _');
    await expect(page.locator('#name')).toHaveValue('ana1');
});

test('no se muestra «Este es el nombre que verá el profesor»', async ({ page }) => {
    await openJoin(page, '?pin=12345');
    await expect(page.locator('body')).not.toContainText('nombre que verá el profesor');
});

test('si el anfitrión cierra la partida, la pantalla vuelve a pedir el PIN con un aviso', async ({ page }) => {
    await openJoin(page, '?pin=12345');
    await expect(page.locator('#pin-display')).toBeVisible();
    await page.route('**/api/validate-pin/**', route => route.fulfill({ json: { valid: false } }));
    await expect(page.locator('#pinModal')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('#pinModalError')).toContainText('Esta partida ya no existe');
    await expect(page.locator('#pin-display')).toBeHidden();
});
