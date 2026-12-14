import { type GenerateConst, getGenerateConst } from "./const.ts";
import { pickData, pickStringData } from "./pickData.ts";
import {
  type GenerateOptions,
  type GentlElement,
  type GentlHTMLElement,
  type GentlJInputData,
  type QueryRoot,
  type QueryRootWrapper,
  type Logger,
  type IncludeIo,
} from "./types.ts";

// data-gen-repeat のクローン直前に挿入した「改行＋インデント」テキストノードは
// クローン要素自身ではないため、再 bake 時のクローン除去だけでは残り、空白行が毎パス増殖する。
// クローンを除去する際は直前の空白のみテキストノードも併せて除去し、再 bake の冪等性を保つ。
const removeClonedElement = (e: GentlElement): void => {
  const prev = e.previousSibling;
  if (prev && prev.nodeType === 3 && (prev.textContent || "").trim() === "") {
    prev.remove();
  }
  e.remove();
};

// data-gen-if の真偽判定（README 準拠）。
// 配列は length > 0 で判定し、空配列 [] は偽。それ以外は JavaScript の真偽値
// （false / undefined / null / 0 / "" は偽。{} や文字列 "false" は真のまま）。
const isGenIfTruthy = (value: unknown): boolean => {
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  return Boolean(value);
};

const describeType = (value: unknown): string => {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
};

type SkipRepeatParams = {
  error: Error;
  reason: string;
  repeatValue: string;
  logger?: Logger;
  generateOptions: GenerateOptions;
  generateConst: GenerateConst;
};

// data-gen-repeat を描画できないときの扱い。
// 既定ではその repeat を 0 件として扱い（何も描画しない）、データ参照エラーと同じ経路
// （logger があれば warn、無ければ console.warn）で警告して処理を続ける。
// strictRepeat が true のときは従来どおり例外を投げる。
const skipRepeat = ({
  error,
  reason,
  repeatValue,
  logger,
  generateOptions,
  generateConst,
}: SkipRepeatParams): void => {
  if (generateOptions.strictRepeat) {
    throw error;
  }
  if (logger) {
    logger({
      level: "warn",
      message: `Repeat skipped: ${reason}`,
      context: {
        attribute: generateConst.attributes.repeat,
        formula: repeatValue,
        error,
      },
      timestamp: new Date(),
    });
  } else {
    console.warn(`[Gentl] Repeat skipped: ${reason} (${generateConst.attributes.repeat}="${repeatValue}")`);
  }
};

// emptyTemplateContent 用: gentl のテンプレート（template[data-gen-scope]）の中身だけを空にする。
// タグと属性は残す（:nth-of-type 等の並び順に依存する CSS を変えないため）。
// 対象は data-gen-scope を持つ template のみ（gentl が処理対象として識別するのと同じ条件）。
// data-gen-scope の無い <template> はサイト側の JS が実行時に使うものかもしれないので触らない。
// スコープ指定（scope）に関係なく、出力に残る全ての gentl テンプレートが対象。
// HTML の template は子が content（DocumentFragment）側にあるので両方を空にする
// （xmlDocument では template も通常の要素で、子は要素直下にある）。
// 入れ子の template は外側の content の中にあるので、外側を空にすれば一緒に消える。
const emptyTemplateContents = (root: QueryRoot, generateConst: GenerateConst): void => {
  root
    .querySelectorAll(generateConst.queries.allTemplates)
    .forEach((template) => {
      const content = (template as Partial<HTMLTemplateElement>).content;
      if (content) {
        while (content.firstChild) {
          content.removeChild(content.firstChild);
        }
      }
      while (template.firstChild) {
        template.removeChild(template.firstChild);
      }
    });
};

const isScopeMatched =(scopeAttribute: string | null, targetScope: string | undefined): boolean => {
  // targetScopeが未定義または空文字列の場合、すべてのテンプレートを処理
  if (!targetScope || targetScope.trim() === "") {
    return true;
  }
  
  // scopeAttributeが未定義またはnullまたは空文字列の場合、マッチしない
  if (!scopeAttribute || scopeAttribute.trim() === "") {
    return false;
  }
  
  // scopeAttributeをスペースで分割してスコープリストを取得
  const scopeList = scopeAttribute.split(/\s+/).filter(s => s.length > 0);
  
  // targetScopeがスコープリストに含まれているかチェック
  return scopeList.includes(targetScope);
};

type ExpandTemplateTagParams = {
  scopeTemplate: GentlHTMLElement;
  queryRootWrapper: QueryRootWrapper;
  data: GentlJInputData;
  includeIo?: IncludeIo;
  logger?: Logger;
  generateOptions: GenerateOptions;
  generateConst: GenerateConst;
};

const expandEditingRootChildren = (
  editingRoot: ParentNode,
  { generateConst, generateOptions, scopeTemplate }: ExpandTemplateTagParams
) => {
  const children = Array.from(editingRoot.childNodes).filter((e) => e.nodeType === 1);
  
  // Only reverse if inserting after (default behavior)
  if (!scopeTemplate.hasAttribute(generateConst.attributes.insertBefore)) {
    children.reverse();
  }

  // テンプレート行のインデントを検出（クローン間に「改行＋インデント」を挿入するため）。
  // insert-before 時はループ中に previousSibling が変化するので、必ずループ前に確定させる。
  const prev = scopeTemplate.previousSibling;
  const indent =
    prev && prev.nodeType === 3
      ? (prev.textContent || "").match(/[ \t]*$/)?.[0] || ""
      : "";
  const separator = "\n" + indent;

  children.forEach((e) => {
      const element = e as GentlElement;
      const attributes = element.getAttributeNames();
      const entries = attributes.map((a) => [a, element.getAttribute(a)]);
      attributes.forEach((a) => element.removeAttribute(a));
      element.setAttribute(
        generateConst.attributes.cloned,
        scopeTemplate.getAttribute(generateConst.attributes.scope) || ""
      );
      entries.forEach(([name, value]) => {
        if (generateConst.attributeNames.has(name || "")) {
          return;
        }
        element.setAttribute(name || "", value || "");
      });

      generateConst.attributeNames.forEach((attr) => {
        element
          .querySelectorAll(`[${attr}]`)
          .forEach((e) => e.removeAttribute(attr));
      });
      
      // Check if template has insert-before attribute
      const insertPosition = scopeTemplate.hasAttribute(generateConst.attributes.insertBefore) 
        ? "beforebegin" 
        : "afterend";
      scopeTemplate.insertAdjacentElement(insertPosition, element);
      // </li><li> のような改行なし連結を防ぐため、クローン直前に改行＋インデントを挿入する
      element.insertAdjacentText("beforebegin", separator);
    });
};

const expandTemplateTag = async ({
  scopeTemplate,
  queryRootWrapper,
  data: baseData,
  includeIo,
  logger,
  generateOptions,
  generateConst,
}: ExpandTemplateTagParams): Promise<void> => {
  // data-gen-if at template tag
  if (scopeTemplate.hasAttribute(generateConst.attributes.if)) {
    const ifValue = scopeTemplate.getAttribute(generateConst.attributes.if);
    if (!isGenIfTruthy(pickData(ifValue, baseData, logger))) {
      return;
    }
  }

  // data-gen-comment at template tag
  if (scopeTemplate.hasAttribute(generateConst.attributes.comment)) {
    return;
  }

  // data-gen-include
  const includeKey = scopeTemplate.getAttribute(
    generateConst.attributes.include
  );

  if (includeKey) {
    // includeIoが存在しない場合はエラーとして取り扱う
    if (!includeIo) {
      const error = new Error(`includeIo function is required when using data-gen-include attribute with key "${includeKey}"`);
      if (logger) {
        logger({
          level: 'error',
          message: 'includeIo function is required',
          context: {
            attribute: 'data-gen-include',
            formula: includeKey,
            error: error
          },
          timestamp: new Date()
        });
      } else {
        console.error(`[Gentl] includeIo function is required for key "${includeKey}":`, error);
      }
      return;
    }

    let htmlContent = "";
    try {
      htmlContent = await includeIo(includeKey, baseData);
    } catch (error) {
      if (logger) {
        logger({
          level: 'error',
          message: 'Failed to load include content',
          context: {
            attribute: 'data-gen-include',
            formula: includeKey,
            error: error instanceof Error ? error : new Error(String(error))
          },
          timestamp: new Date()
        });
      } else {
        console.error(`[Gentl] Failed to load include content for key "${includeKey}":`, error);
      }
      return;
    }

    const editingRoot = queryRootWrapper({
      html: htmlContent,
      rootType: "childElement",
    });

    // Recursively process nested data-gen-scope templates in included content
    const scopeElements = editingRoot.querySelectorAll<GentlHTMLElement>(generateConst.queries.scope);
    await Promise.all(
      Array.from(scopeElements).filter((e) => isScopeMatched(e.getAttribute(generateConst.attributes.scope), generateOptions.scope)).map(async (e) => {
        await expandTemplateTag({
          scopeTemplate: e,
          queryRootWrapper,
          data: baseData,
          includeIo,
          logger,
          generateOptions,
          generateConst,
        });
        e.remove();
      })
    );

    // data-gen-text
    editingRoot.querySelectorAll(generateConst.queries.text).forEach((e) => {
      e.textContent = pickStringData(
        e.getAttribute(generateConst.attributes.text),
        baseData,
        logger
      );
    });

    // data-gen-html
    editingRoot.querySelectorAll(generateConst.queries.html).forEach((e) => {
      e.innerHTML = pickStringData(
        e.getAttribute(generateConst.attributes.html),
        baseData,
        logger
      );
    });

    // data-gen-json
    editingRoot.querySelectorAll(generateConst.queries.json).forEach((e) => {
      e.innerHTML = JSON.stringify(pickData(
        e.getAttribute(generateConst.attributes.json),
        baseData,
        logger
      ));
    });

    // data-gen-attrs
    editingRoot.querySelectorAll(generateConst.queries.attrs).forEach((e) => {
      const attrs = e.getAttribute(generateConst.attributes.attrs) || "";
      attrs.split(",").forEach((attr) => {
        const [key, value] = attr.split(":").map((s) => s.trim());
        if (!key) return;

        const resolvedValue = pickData(value, baseData, logger);
        if (resolvedValue === undefined || resolvedValue === null) {
          e.removeAttribute(key);
        } else {
          e.setAttribute(key, resolvedValue);
        }
      });
    });

    // data-gen-if
    editingRoot.querySelectorAll(generateConst.queries.if).forEach((e) => {
      const ifValue = e.getAttribute(generateConst.attributes.if) || "";
      if (!isGenIfTruthy(pickData(ifValue, baseData, logger))) {
        e.remove();
      }
    });

    expandEditingRootChildren(editingRoot, {
      data: baseData,
      generateConst,
      generateOptions,
      queryRootWrapper,
      scopeTemplate,
    });
    return;
  }

  // data-gen-repeat
  const repeatValue = scopeTemplate.getAttribute(
    generateConst.attributes.repeat
  );
  const repeatNameValue = (
    scopeTemplate.getAttribute(generateConst.attributes.repeatName) || ""
  ).trim();

  if (repeatValue && !repeatNameValue) {
    // README どおり、data-gen-repeat-name が無い repeat は描画せずスキップする（警告のみ）。
    // strictRepeat 指定時のみ従来どおり例外にする。
    skipRepeat({
      error: new Error(
        `${generateConst.attributes.repeat} depend ${generateConst.attributes.repeatName}`
      ),
      reason: `${generateConst.attributes.repeatName} is missing`,
      repeatValue,
      logger,
      generateOptions,
      generateConst,
    });
    return;
  }

  const dataArray: GentlJInputData[] | undefined = (() => {
    if (!repeatValue) {
      return [baseData];
    }

    const pickedData = pickData(repeatValue, baseData, logger);
    if (!Array.isArray(pickedData)) {
      // 対象が配列でない（undefined・null・文字列・オブジェクト等）ときは 0 件として扱い、警告する。
      skipRepeat({
        error: new Error(
          `"${repeatNameValue}" is not array at ${generateConst.attributes.repeat}`
        ),
        reason: `"${repeatValue}" is not array (${describeType(pickedData)})`,
        repeatValue,
        logger,
        generateOptions,
        generateConst,
      });
      return undefined;
    }

    // 入力配列の参照を返すと後続の reverse() が呼び出し側 data を破壊するためコピーを返す (issue #2)
    return [...pickedData];
  })();

  if (!dataArray) {
    return;
  }

  // Only reverse if inserting after (default behavior)
  // When inserting before, keep original order
  if (!scopeTemplate.hasAttribute(generateConst.attributes.insertBefore)) {
    dataArray.reverse();
  }

  await Promise.all(
    dataArray.map(async (originData) => {
    const editingRoot = queryRootWrapper({
      html: scopeTemplate.innerHTML,
      rootType: "childElement",
    });
    const data = repeatNameValue
      ? { ...baseData, [repeatNameValue]: originData }
      : originData;

    // remove data-gen-comment at scoped template
    editingRoot.querySelectorAll(generateConst.queries.comment).forEach((e) => {
      e.remove();
    });

    // remove data-gen-cloned at scoped template
    editingRoot.querySelectorAll(generateConst.queries.cloned).forEach((e) => {
      if (isScopeMatched(e.getAttribute(generateConst.queries.cloned), generateOptions.scope)) {
        return;
      }
      e.remove();
    });

    // children of data-gen-scope
    const scopeElements = editingRoot.querySelectorAll<GentlHTMLElement>(generateConst.queries.scope);
    await Promise.all(
      Array.from(scopeElements).filter((e) => isScopeMatched(e.getAttribute(generateConst.attributes.scope), generateOptions.scope)).map(async (e) => {
        await expandTemplateTag({
          scopeTemplate: e,
          queryRootWrapper,
          data,
          includeIo,
          logger,
          generateOptions,
          generateConst,
        });
        e.remove();
      })
    );

    // data-gen-text
    editingRoot.querySelectorAll(generateConst.queries.text).forEach((e) => {
      e.textContent = pickStringData(
        e.getAttribute(generateConst.attributes.text),
        data,
        logger
      );
    });

    // data-gen-html
    editingRoot.querySelectorAll(generateConst.queries.html).forEach((e) => {
      e.innerHTML = pickStringData(
        e.getAttribute(generateConst.attributes.html),
        data,
        logger
      );
    });

    // data-gen-json
    editingRoot.querySelectorAll(generateConst.queries.json).forEach((e) => {
      e.innerHTML = JSON.stringify(pickData(
        e.getAttribute(generateConst.attributes.json),
        data,
        logger
      ));
    });

    // data-gen-attrs
    editingRoot.querySelectorAll(generateConst.queries.attrs).forEach((e) => {
      const attrs = e.getAttribute(generateConst.attributes.attrs) || "";
      attrs.split(",").forEach((attr) => {
        const [key, value] = attr.split(":").map((s) => s.trim());
        if (!key) return;

        const resolvedValue = pickData(value, data, logger);
        if (resolvedValue === undefined || resolvedValue === null) {
          e.removeAttribute(key);
        } else {
          e.setAttribute(key, resolvedValue);
        }
      });
    });

    // data-gen-if
    editingRoot.querySelectorAll(generateConst.queries.if).forEach((e) => {
      const ifValue = e.getAttribute(generateConst.attributes.if) || "";
      if (!isGenIfTruthy(pickData(ifValue, data, logger))) {
        e.remove();
      }
    });

    expandEditingRootChildren(editingRoot, {
      data,
      generateConst,
      generateOptions,
      queryRootWrapper,
      scopeTemplate,
    });
    })
  );
};

export const getDefaultGenerateOptions = (): GenerateOptions => ({
  scope: "",
  attributePrefix: "data-gen",
  templateTagName: "template",
  strictRepeat: false,
  emptyTemplateContent: false,
});

export type GenerateParams = {
  root: QueryRoot;
  queryRootWrapper: QueryRootWrapper;
  data: GentlJInputData;
  includeIo?: IncludeIo;
  logger?: Logger;
  options?: Partial<GenerateOptions>;
};

export const generate = async ({
  root,
  queryRootWrapper,
  data,
  includeIo,
  logger,
  options,
}: GenerateParams): Promise<QueryRoot> => {
  const generateOptions: GenerateOptions = {
    ...getDefaultGenerateOptions(),
    ...options,
  };

  const generateConst = getGenerateConst(generateOptions);

  // remove data-gen-cloned at root
  root.querySelectorAll(generateConst.queries.cloned).forEach((e) => {
    if (!isScopeMatched(e.getAttribute(generateConst.attributes.scope), generateOptions.scope)) {
      return;
    }
    removeClonedElement(e as GentlElement);
  });

  const rootScopeElements = root.querySelectorAll<GentlHTMLElement>(generateConst.queries.scope);
  await Promise.all(
    Array.from(rootScopeElements).map(async (e) =>
      await expandTemplateTag({
        scopeTemplate: e,
        queryRootWrapper,
        data,
        includeIo,
        logger,
        generateOptions,
        generateConst,
      })
    )
  );

  // 全テンプレートの展開（repeat / if / include / 入れ子 / insert-before）が終わってから空にする。
  // 展開はテンプレートの中身を読むので、これより前に空にしてはいけない。
  if (generateOptions.emptyTemplateContent) {
    emptyTemplateContents(root, generateConst);
  }

  return root;
};
