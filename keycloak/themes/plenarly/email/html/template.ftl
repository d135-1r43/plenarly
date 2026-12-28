<#-- The frame of every mail from Keycloak. The contact form's mail looks the same: src/main/resources/templates/ContactResource -->
<#macro emailLayout>
<!DOCTYPE html>
<html lang="${locale.language}" dir="${(ltr)?then('ltr','rtl')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light">
<title>Plenarly</title>
<style>
h1 { margin: 0 0 16px; font: 700 26px/1.2 'Archivo', 'Helvetica Neue', Arial, sans-serif; color: #1f1a33; }
p { margin: 0 0 16px; }
a { color: #1f1a33; }
@media (max-width: 480px) { .inner { padding-left: 24px !important; padding-right: 24px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:#f2f1f7">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f2f1f7"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;border-radius:8px;overflow:hidden">
<tr><td bgcolor="#e3e9f8" style="font:700 28px/1.2 'Helvetica Neue',Arial,sans-serif;color:#1f1a33"><img src="${properties.appUrl}/mail/header.jpg" width="600" alt="Plenarly" style="display:block;width:100%;height:auto;border:0"></td></tr>
<tr><td class="inner" style="padding:36px 36px 24px;font:400 17px/1.5 'Source Sans 3','Helvetica Neue',Arial,sans-serif;color:#1f1a33">
<#nested>
</td></tr>
</table>
<p style="margin:20px 0 0;font:400 14px/1.5 'Source Sans 3','Helvetica Neue',Arial,sans-serif;color:#57526b"><a href="${properties.appUrl}/impressum" style="color:#57526b">${msg("legalImprint")}</a> &nbsp; <a href="${properties.appUrl}/datenschutz" style="color:#57526b">${msg("legalPrivacy")}</a></p>
</td></tr></table>
</body>
</html>
</#macro>

<#-- A mail that asks for one click -->
<#macro action title text button note>
<@emailLayout>
<h1>${title}</h1>
<p>${text}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0"><tr><td bgcolor="#2c2647" style="border-radius:5px"><a href="${link}" style="display:inline-block;padding:14px 26px;font:600 17px/1.2 'Source Sans 3','Helvetica Neue',Arial,sans-serif;color:#ffffff;text-decoration:none">${button}</a></td></tr></table>
<p>${msg("mailExpires", linkExpirationFormatter(linkExpiration))} ${note}</p>
</@emailLayout>
</#macro>
