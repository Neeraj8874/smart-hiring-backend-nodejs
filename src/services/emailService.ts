export async function sendMauticEmail(
    email: string,
    name: string,
    { testLink, expiresAt }: { testLink: string; expiresAt: string }
  ) {
    // TODO: Integrate with Mautic API
    console.log(`Sending email to ${email} (${name}) with link ${testLink} expiring at ${expiresAt}`);
  }
  