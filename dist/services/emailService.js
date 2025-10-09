"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendMauticEmail = sendMauticEmail;
async function sendMauticEmail(email, name, { testLink, expiresAt }) {
    // TODO: Integrate with Mautic API
    console.log(`Sending email to ${email} (${name}) with link ${testLink} expiring at ${expiresAt}`);
}
