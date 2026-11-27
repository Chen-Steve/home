class TextFormatter {
  constructor(element) {
    this.element = element;
    this.element.addEventListener('keydown', (e) => this.handleKeydown(e));
    this.element.addEventListener('copy', (e) => this.handleCopy(e));
    this.element.addEventListener('cut', (e) => this.handleCopy(e));
    this.element.addEventListener('paste', (e) => this.handlePaste(e));
  }

  handleKeydown(e) {
    if (e.ctrlKey) this.handleFormattingShortcuts(e);
    if (e.altKey) this.handleFontSizeShortcuts(e);
  }

  handleFormattingShortcuts(e) {
    const tagMap = { b: 'strong', i: 'em', u: 'u' };
    const tag = tagMap[e.key.toLowerCase()];
    if (!tag) return;
    e.preventDefault();
    this.toggleInlineFormat(tag);
  }

  toggleInlineFormat(tagName) {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    if (range.collapsed || !this.element.contains(range.commonAncestorContainer)) return;

    const start = this.textOffset(range.startContainer, range.startOffset);
    const end = this.textOffset(range.endContainer, range.endOffset);

    if (this.rangeIsFormatted(range, tagName)) this.removeFormat(range, tagName);
    else this.applyFormat(range, tagName);

    this.element.normalize();
    this.selectTextOffsets(start, end);
  }

  rangeIsFormatted(range, tagName) {
    const texts = this.textNodesInRange(range);
    return texts.length > 0 && texts.every((node) => this.getParentWithTag(node, tagName));
  }

  textNodesInRange(range) {
    const nodes = [];
    const walker = document.createTreeWalker(this.element, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.length && this.rangesOverlap(range, node)) nodes.push(node);
    }
    return nodes;
  }

  rangesOverlap(range, node) {
    const nodeRange = document.createRange();
    nodeRange.selectNodeContents(node);
    return range.compareBoundaryPoints(Range.END_TO_START, nodeRange) < 0
      && range.compareBoundaryPoints(Range.START_TO_END, nodeRange) > 0;
  }

  applyFormat(range, tagName) {
    const fragment = range.extractContents();
    if (!fragment.textContent && !fragment.querySelector('br')) return;
    this.stripTag(fragment, tagName);
    const wrapper = document.createElement(tagName);
    wrapper.appendChild(fragment);
    range.insertNode(wrapper);
  }

  removeFormat(range, tagName) {
    const tags = [...this.element.querySelectorAll(tagName)]
      .filter((el) => this.elementOverlapsRange(el, range))
      .reverse();
    const fullyInside = new Set(tags.filter((el) => this.elementInsideRange(el, range)));
    tags.forEach((el) => {
      if (!el.isConnected) return;
      if (fullyInside.has(el)) this.unwrapTag(el);
      else this.splitOff(el, range);
    });
  }

  elementOverlapsRange(el, range) {
    const elRange = document.createRange();
    elRange.selectNodeContents(el);
    return range.compareBoundaryPoints(Range.END_TO_START, elRange) < 0
      && range.compareBoundaryPoints(Range.START_TO_END, elRange) > 0;
  }

  elementInsideRange(el, range) {
    const elRange = document.createRange();
    elRange.selectNodeContents(el);
    return range.compareBoundaryPoints(Range.START_TO_START, elRange) <= 0
      && range.compareBoundaryPoints(Range.END_TO_END, elRange) >= 0;
  }

  splitOff(tag, range) {
    const tagRange = document.createRange();
    tagRange.selectNodeContents(tag);
    const middle = range.cloneRange();
    if (middle.compareBoundaryPoints(Range.START_TO_START, tagRange) < 0) {
      middle.setStart(tagRange.startContainer, tagRange.startOffset);
    }
    if (middle.compareBoundaryPoints(Range.END_TO_END, tagRange) > 0) {
      middle.setEnd(tagRange.endContainer, tagRange.endOffset);
    }
    if (middle.collapsed) return;

    let startNode = middle.startContainer;
    let startOffset = middle.startOffset;
    let endNode = middle.endContainer;
    let endOffset = middle.endOffset;

    if (endNode.nodeType === Node.TEXT_NODE && endOffset < endNode.length) {
      endNode.splitText(endOffset);
    }
    if (startNode.nodeType === Node.TEXT_NODE && startOffset > 0) {
      const split = startNode.splitText(startOffset);
      if (endNode === startNode) endNode = split;
      startNode = split;
    }

    const startChild = startNode === tag ? tag.childNodes[startOffset] : this.topChild(tag, startNode);
    const endChild = endNode === tag
      ? tag.childNodes[Math.max(0, endOffset - 1)]
      : this.topChild(tag, endNode);
    if (!startChild || !endChild) return;

    const moving = [];
    for (let node = startChild; node; node = node.nextSibling) {
      moving.push(node);
      if (node === endChild) break;
    }
    const trailing = [];
    for (let node = endChild.nextSibling; node; node = node.nextSibling) trailing.push(node);

    const parent = tag.parentNode;
    const anchor = tag.nextSibling;
    moving.forEach((node) => parent.insertBefore(node, anchor));
    moving.forEach((node) => this.stripTag(node, tag.tagName));

    if (trailing.length) {
      const afterTag = document.createElement(tag.tagName);
      trailing.forEach((node) => afterTag.appendChild(node));
      if (afterTag.textContent || afterTag.querySelector('br')) parent.insertBefore(afterTag, anchor);
    }
    if (!tag.textContent && !tag.querySelector('br')) tag.remove();
  }

  topChild(tag, node) {
    let current = node;
    while (current && current.parentNode !== tag) current = current.parentNode;
    return current;
  }

  stripTag(root, tagName) {
    if (!root || (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE)) return;
    const match = tagName.toLowerCase();
    const nodes = [...root.querySelectorAll(tagName)];
    [...root.childNodes].forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE && child.tagName.toLowerCase() === match) nodes.push(child);
    });
    nodes.reverse().forEach((el) => {
      if (el.parentNode) this.unwrapTag(el);
    });
  }

  textOffset(node, offset) {
    const range = document.createRange();
    range.setStart(this.element, 0);
    range.setEnd(node, offset);
    return range.toString().length;
  }

  selectTextOffsets(start, end) {
    const startPos = this.positionAt(start, true);
    const endPos = this.positionAt(end, false);
    const range = document.createRange();
    range.setStart(startPos.node, startPos.offset);
    range.setEnd(endPos.node, endPos.offset);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  positionAt(target, moveToNext) {
    const walker = document.createTreeWalker(this.element, NodeFilter.SHOW_TEXT);
    let remaining = target;
    let last = null;
    let node;
    while ((node = walker.nextNode())) {
      last = node;
      if (remaining < node.length) return { node, offset: remaining };
      if (remaining === node.length) {
        if (!moveToNext) return { node, offset: remaining };
        const next = walker.nextNode();
        if (next) return { node: next, offset: 0 };
        return { node, offset: remaining };
      }
      remaining -= node.length;
    }
    if (last) return { node: last, offset: last.length };
    return { node: this.element, offset: this.element.childNodes.length };
  }

  getParentWithTag(node, tagName) {
    const match = tagName.toLowerCase();
    let current = node;
    while (current && current !== this.element) {
      if (current.nodeType === Node.ELEMENT_NODE && current.tagName.toLowerCase() === match) {
        return current;
      }
      current = current.parentNode;
    }
    return null;
  }

  unwrapTag(element) {
    const parent = element.parentNode;
    while (element.firstChild) {
      parent.insertBefore(element.firstChild, element);
    }
    parent.removeChild(element);
  }

  handleFontSizeShortcuts(e) {
    const sizeChanges = {
      '+': 2,
      '=': 2,
      '-': -2,
      Add: 2,
      Subtract: -2
    };
    const change = sizeChanges[e.key];
    if (!change) return;
    e.preventDefault();
    this.changeFontSize(change);
  }

  changeFontSize(change) {
    const currentSize = parseInt(window.getComputedStyle(this.element).fontSize, 10);
    const newSize = formatters.clamp(currentSize + change, 12, 32);
    this.element.style.fontSize = `${newSize}px`;
    this.element.dispatchEvent(new CustomEvent('fontSizeChanged', {
      detail: { fontSizePx: newSize }
    }));
  }

  handleCopy(e) {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    if (!this.element.contains(range.commonAncestorContainer)) return;

    const holder = document.createElement('div');
    holder.appendChild(range.cloneContents());
    let html = holder.innerHTML;
    let node = range.commonAncestorContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    const tags = [];
    while (node && node !== this.element) {
      const tag = node.tagName && node.tagName.toLowerCase();
      if (tag === 'strong' || tag === 'b') tags.push('strong');
      else if (tag === 'em' || tag === 'i') tags.push('em');
      else if (tag === 'u') tags.push('u');
      node = node.parentNode;
    }
    tags.forEach((tag) => {
      html = `<${tag}>${html}</${tag}>`;
    });
    e.clipboardData.setData('text/html', `<span data-note-copy="1">${html}</span>`);
    e.clipboardData.setData('text/plain', selection.toString());
    e.preventDefault();

    if (e.type !== 'cut') return;
    range.deleteContents();
    this.element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteByCut' }));
  }

  handlePaste(e) {
    const data = e.clipboardData;
    if (!data) return;
    e.preventDefault();

    const html = data.getData('text/html');
    const fragment = this.isInternalHtml(html)
      ? this.sanitizeNoteHtml(html)
      : this.plainFragment(data.getData('text/plain'));
    this.trimEdgeBreaks(fragment);
    if (!this.insertFragment(fragment)) return;
    this.element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
  }

  isInternalHtml(html) {
    return html.includes('data-note-copy="1"') || html.includes("data-note-copy='1'");
  }

  plainFragment(text) {
    const fragment = document.createDocumentFragment();
    const normalized = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/^\n+|\n+$/g, '');
    normalized.split('\n').forEach((line, index) => {
      if (index > 0) fragment.appendChild(document.createElement('br'));
      if (line) fragment.appendChild(document.createTextNode(line));
    });
    return fragment;
  }

  sanitizeNoteHtml(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const fragment = document.createDocumentFragment();
    this.appendSanitized(template.content, fragment);
    return fragment;
  }

  appendSanitized(source, target) {
    const inline = { strong: 'strong', b: 'strong', em: 'em', i: 'em', u: 'u' };
    source.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent.replace(/[\r\n]/g, '');
        if (text) target.appendChild(document.createTextNode(text));
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const tag = child.tagName.toLowerCase();
      if (tag === 'br') {
        target.appendChild(document.createElement('br'));
        return;
      }
      if (inline[tag]) {
        const el = document.createElement(inline[tag]);
        this.appendSanitized(child, el);
        target.appendChild(el);
        return;
      }
      this.appendSanitized(child, target);
    });
  }

  trimEdgeBreaks(parent) {
    const trim = (node, edge) => {
      let child = edge === 'start' ? node.firstChild : node.lastChild;
      while (child) {
        const next = edge === 'start' ? child.nextSibling : child.previousSibling;
        if (child.nodeName === 'BR') {
          node.removeChild(child);
          child = next;
          continue;
        }
        if (child.nodeType === Node.TEXT_NODE) {
          const cleaned = edge === 'start'
            ? child.textContent.replace(/^[\r\n]+/, '')
            : child.textContent.replace(/[\r\n]+$/, '');
          if (cleaned !== child.textContent) child.textContent = cleaned;
          if (!child.textContent) {
            node.removeChild(child);
            child = next;
            continue;
          }
          return;
        }
        if (child.nodeType === Node.ELEMENT_NODE) {
          trim(child, edge);
          if (!child.hasChildNodes()) {
            node.removeChild(child);
            child = next;
            continue;
          }
        }
        return;
      }
    };
    trim(parent, 'start');
    trim(parent, 'end');
  }

  insertFragment(fragment) {
    if (!fragment.hasChildNodes()) return false;
    const selection = window.getSelection();
    if (!selection) return false;

    let range;
    if (selection.rangeCount > 0 && this.element.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      range = selection.getRangeAt(0);
    } else {
      range = document.createRange();
      range.selectNodeContents(this.element);
      range.collapse(false);
    }

    range.deleteContents();
    const last = fragment.lastChild;
    range.insertNode(fragment);
    range.setStartAfter(last);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }
}

window.TextFormatter = TextFormatter;
