<#macro content>
<#-- The app's own pages; client.baseUrl is where the app runs -->
<#if client?? && client.baseUrl?has_content>
<p class="legallinks">
  <a href="${client.baseUrl?remove_ending("/")}/impressum">${msg("legalImprint")}</a>
  <a href="${client.baseUrl?remove_ending("/")}/datenschutz">${msg("legalPrivacy")}</a>
</p>
</#if>
</#macro>
