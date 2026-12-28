<#ftl output_format="plainText">
<#assign actions><#list requiredActions![] as action>${msg("requiredAction.${action}")}<#sep>, </#list></#assign>
<#import "action.ftl" as layout>
<@layout.action title=msg("updateTitle") text=msg("updateText", actions) note=msg("updateNote") />
