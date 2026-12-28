<#outputformat "plainText">
<#assign actions><#list requiredActions![] as action>${msg("requiredAction.${action}")}<#sep>, </#list></#assign>
</#outputformat>
<#import "template.ftl" as layout>
<@layout.action title=msg("updateTitle") text=msg("updateText", actions) button=msg("updateButton") note=msg("updateNote") />
