'use strict';
const keys = ['WHATSAPP_ENABLED', 'WHATSAPP_AUTO_INIT', 'SAFE_ORDER_POLLING_ENABLED', 'AUTH_EMAIL_ENABLED'];
const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
beforeEach(() => {
    jest.resetModules();
    keys.forEach(key => delete process.env[key]);
});
afterEach(() => {
    for (const key of keys) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
    }
});

test.each([undefined, 'false', 'TRUE', 'true'])('safe polling requires literal opt-in: %p', async flag => {
    if (flag !== undefined) process.env.SAFE_ORDER_POLLING_ENABLED = flag;
    jest.doMock('../app', () => ({}));
    require('../config/config').safeLocalProductionMode = true;
    const dependencies = {
        appInstance: { listen: jest.fn(() => ({ close: jest.fn() })) },
        connectDatabase: jest.fn(async () => {}),
        fulfillment: { start: jest.fn() }, providerSync: { start: jest.fn() },
        whatsapp: { initializeWhatsAppClient: jest.fn(async () => {}) },
        registerProcessHandlers: false, exitOnFailure: false,
    };
    await require('../server').startServer(dependencies);
    expect(dependencies.fulfillment.start).toHaveBeenCalledTimes(flag === 'true' ? 1 : 0);
    expect(dependencies.providerSync.start).not.toHaveBeenCalled();
    expect(dependencies.whatsapp.initializeWhatsAppClient).not.toHaveBeenCalled();
});

test.each([['true', 'true', 1], ['true', 'false', 0], ['false', 'true', 0]])(
    'safe WhatsApp auto-init requires both explicit flags (%s, %s)', async (enabled, auto, calls) => {
        process.env.WHATSAPP_ENABLED = enabled;
        process.env.WHATSAPP_AUTO_INIT = auto;
        jest.doMock('../app', () => ({}));
        require('../config/config').safeLocalProductionMode = true;
        const whatsapp = { initializeWhatsAppClient: jest.fn(async () => {}) };
        await require('../server').startServer({
            appInstance: { listen: () => ({}) }, connectDatabase: async () => {},
            fulfillment: { start: jest.fn() }, providerSync: { start: jest.fn() }, whatsapp,
            registerProcessHandlers: false, exitOnFailure: false,
        });
        expect(whatsapp.initializeWhatsAppClient).toHaveBeenCalledTimes(calls);
    }
);

test('safe mode permits only explicitly enabled auth email and test mode always suppresses SMTP', async () => {
    const sendMail = jest.fn(async () => {});
    jest.doMock('nodemailer', () => ({ createTransport: jest.fn(() => ({ sendMail })) }));
    const config = require('../config/config');
    config.safeLocalProductionMode = true;
    config.env = 'production';
    const email = require('../services/email.service');
    const user = { email: 'isolated@example.test', name: 'Owner' };
    await email.sendTwoFactorOtpEmail(user, '123456');
    expect(sendMail).not.toHaveBeenCalled();
    process.env.AUTH_EMAIL_ENABLED = 'true';
    await email.sendEmail({ to: user.email, subject: 'ordinary', html: '<p>message</p>' });
    expect(sendMail).not.toHaveBeenCalled();
    await email.sendTwoFactorOtpEmail(user, '123456');
    await email.sendVerificationEmail(user, 'verification-proof');
    expect(sendMail).toHaveBeenCalledTimes(2);
    config.env = 'test';
    await email.sendTwoFactorOtpEmail(user, '123456');
    expect(sendMail).toHaveBeenCalledTimes(2);
});

test.each([undefined, 'false', 'TRUE', 'true'])('WhatsApp client in safe mode requires literal opt-in: %p', async flag => {
    if (flag !== undefined) process.env.WHATSAPP_ENABLED = flag;
    const initialize = jest.fn(async () => {});
    const Client = jest.fn(() => ({ on: jest.fn(), initialize }));
    jest.doMock('whatsapp-web.js', () => ({ Client, LocalAuth: jest.fn() }));
    require('../config/config').safeLocalProductionMode = true;
    const whatsapp = require('../modules/whatsapp/whatsapp.service');
    await whatsapp.initializeWhatsAppClient();
    expect(initialize).toHaveBeenCalledTimes(flag === 'true' ? 1 : 0);
    if (flag !== 'true') {
        await expect(whatsapp.sendWhatsAppMessage('invalid', 'message')).resolves.toEqual({ deliveryStatus: 'SKIPPED' });
        await expect(whatsapp.sendAdminNotification('message')).resolves.toBeNull();
    }
});
