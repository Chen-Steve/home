class TextFormatter {
  constructor(element) {
    this.element = element;
    this.element.addEventListener('keydown', (e) => this.handleKeydown(e));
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

    const parentTag = this.getParentWithTag(range.commonAncestorContainer, tagName);
    if (parentTag) {
      this.unwrapTag(parentTag);
    } else {
      const wrapper = document.createElement(tagName);
      try {
        range.surroundContents(wrapper);
      } catch (_) {
        const fragment = range.extractContents();
        wrapper.appendChild(fragment);
        range.insertNode(wrapper);
      }
    }

    this.selectTextOffsets(start, end);
  }

  textOffset(node, offset) {
    const range = document.createRange();
    range.setStart(this.element, 0);
    range.setEnd(node, offset);
    return range.toString().length;
  }

  selectTextOffsets(start, end) {
    const startPos = this.positionAt(start);
    const endPos = this.positionAt(end);
    const range = document.createRange();
    range.setStart(startPos.node, startPos.offset);
    range.setEnd(endPos.node, endPos.offset);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  positionAt(target) {
    const walker = document.createTreeWalker(this.element, NodeFilter.SHOW_TEXT);
    let remaining = target;
    let last = null;
    let node;
    while ((node = walker.nextNode())) {
      last = node;
      if (remaining <= node.length) return { node, offset: remaining };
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
}

window.TextFormatter = TextFormatter;
