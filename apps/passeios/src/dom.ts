type Child = Node | string | null;

/** An element with its properties and children. */
export function make<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, properties: Partial<HTMLElementTagNameMap[Tag]> = {}, ...children: Child[]): HTMLElementTagNameMap[Tag] {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children.filter((child) => child !== null));
  return element;
}

/** One of our own drawings from `icons.ts`, never text that came from somewhere else. */
export function icon(svg: string): Node {
  const template = document.createElement("template");
  template.innerHTML = svg;
  return template.content;
}

/** An element of `index.html`, which has them all. */
export function part<Type extends HTMLElement>(id: string, type: new () => Type): Type {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`the page has no ${id}`);
  return element;
}
