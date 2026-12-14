import { type GenerateOptions } from "./types.ts";

const getScopeAttribute = (o: GenerateOptions) => `${o.attributePrefix}-scope`;

const getTextAttribute = (o: GenerateOptions) => `${o.attributePrefix}-text`;

const getHtmlAttribute = (o: GenerateOptions) => `${o.attributePrefix}-html`;

const getJsonAttribute = (o: GenerateOptions) => `${o.attributePrefix}-json`;

const getClonedAttribute = (o: GenerateOptions) =>
  `${o.attributePrefix}-cloned`;

const getRepeatAttribute = (o: GenerateOptions) =>
  `${o.attributePrefix}-repeat`;

const getRepeatNameAttribute = (o: GenerateOptions) =>
  `${o.attributePrefix}-repeat-name`;

const getIfAttribute = (o: GenerateOptions) => `${o.attributePrefix}-if`;

const getAttrsAttribute = (o: GenerateOptions) => `${o.attributePrefix}-attrs`;

const getIncludeAttribute = (o: GenerateOptions) =>
  `${o.attributePrefix}-include`;

const getCommentAttribute = (o: GenerateOptions) =>
  `${o.attributePrefix}-comment`;

const getInsertBeforeAttribute = (o: GenerateOptions) =>
  `${o.attributePrefix}-insert-before`;

export const getGenerateConst = (o: GenerateOptions) => {
  const attributes = {
    scope: getScopeAttribute(o),
    text: getTextAttribute(o),
    attrs: getAttrsAttribute(o),
    html: getHtmlAttribute(o),
    json: getJsonAttribute(o),
    cloned: getClonedAttribute(o),
    repeat: getRepeatAttribute(o),
    repeatName: getRepeatNameAttribute(o),
    if: getIfAttribute(o),
    include: getIncludeAttribute(o),
    comment: getCommentAttribute(o),
    insertBefore: getInsertBeforeAttribute(o),
  };
  return {
    attributes,
    attributeNames: new Set(Object.values(attributes)),
    queries: {
      // スコープ指定に関係なく、gentl が管理する全テンプレート（emptyTemplateContent 用）
      allTemplates: `${o.templateTagName}[${getScopeAttribute(o)}]`,
      scope: o.scope ? `${o.templateTagName}[${getScopeAttribute(o)}~="${o.scope}"]` : `${o.templateTagName}[${getScopeAttribute(o)}]`,
      text: `[${getTextAttribute(o)}]`,
      html: `[${getHtmlAttribute(o)}]`,
      json: `[${getJsonAttribute(o)}]`,
      attrs: `[${getAttrsAttribute(o)}]`,
      cloned: o.scope ? `[${getClonedAttribute(o)}~="${o.scope}"]` : `[${getClonedAttribute(o)}]`,
      if: `[${getIfAttribute(o)}]`,
      comment: `[${getCommentAttribute(o)}]`,
    },
  };
};

export type GenerateConst = ReturnType<typeof getGenerateConst>;
