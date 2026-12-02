import { init, React, registerFieldType, renderRichText } from '@sveltia/cms';
import { EditorView, keymap } from '@codemirror/view';
import { defaultKeymap, history } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { getCM, Vim, vim } from '@replit/codemirror-vim';

const { createElement: h, useEffect, useRef } = React;

function MarkdownControl({ forID, value = '', onChange, pickFile }) {
  const host = useRef(null);
  const editor = useRef(null);
  const change = useRef(onChange);
  change.current = onChange;
  useEffect(() => {
    const view = new EditorView({
      parent: host.current, doc: value,
      extensions: [
        vim(), history(), markdown(), keymap.of(defaultKeymap), EditorView.lineWrapping,
        EditorView.contentAttributes.of({ id: forID, 'aria-label': '本文' }),
        EditorView.theme({ '.cm-content': { minHeight: '18rem' } }),
        EditorView.updateListener.of(update => {
          if (update.docChanged) change.current(update.state.doc.toString());
        }),
      ],
    });
    editor.current = view;
    return () => { view.destroy(); editor.current = null; };
  }, [forID]);
  useEffect(() => {
    const view = editor.current;
    if (view.state.doc.toString() !== value) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
    }
  }, [value]);

  async function insertImage() {
    const image = await pickFile({ accept: 'image/*' });
    const view = editor.current;
    if (image && view) {
      view.dispatch(view.state.replaceSelection('![](' + encodeURI(image.value).replaceAll(')', '%29') + ')'));
      view.focus();
    }
  }

  return h('div', null, h('button', { type: 'button', onClick: insertImage }, '画像を挿入'), h('div', { ref: host }));
}

function Preview({ value }) {
  const host = useRef(null);
  useEffect(() => renderRichText(host.current, value ?? ''), [value]);
  return h('div', { ref: host });
}

// The CMS has its own global Escape shortcut to close the entry. Let Vim
// finish the mode change before that shortcut sees the key.
function editorEscape(event) {
  if (event.key !== 'Escape' || !(event.target instanceof Element)) return;
  const view = EditorView.findFromDOM(event.target);
  const cm = view && getCM(view);
  if (!cm) return;
  event.stopImmediatePropagation();
  if (event.isComposing) return;
  event.preventDefault();
  if (event.type === 'keydown') Vim.handleKey(cm, '<Esc>', 'user');
}
window.addEventListener('keydown', editorEscape, true);
window.addEventListener('keyup', editorEscape, true);
registerFieldType('vim-markdown', MarkdownControl, Preview);
init();
