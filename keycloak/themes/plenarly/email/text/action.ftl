<#ftl output_format="plainText">
<#macro action title text note>
${title}

${text}

${link}

${msg("mailExpires", linkExpirationFormatter(linkExpiration))} ${note}

--
Plenarly
${msg("legalImprint")}: ${properties.appUrl}/impressum
${msg("legalPrivacy")}: ${properties.appUrl}/datenschutz
</#macro>
