import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $createParagraphNode,
  $createTextNode,
  FORMAT_TEXT_COMMAND,
  UNDO_COMMAND,
  REDO_COMMAND,
  CAN_UNDO_COMMAND,
  CAN_REDO_COMMAND,
  COMMAND_PRIORITY_CRITICAL,
} from 'lexical';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { HeadingNode, QuoteNode, $createHeadingNode, $createQuoteNode, $isHeadingNode } from '@lexical/rich-text';
import {
  ListNode,
  ListItemNode,
  INSERT_UNORDERED_LIST_COMMAND,
  INSERT_ORDERED_LIST_COMMAND,
  REMOVE_LIST_COMMAND,
  $isListNode,
} from '@lexical/list';
import { $setBlocksType } from '@lexical/selection';
import { $generateHtmlFromNodes, $generateNodesFromDOM } from '@lexical/html';
import { $getNearestNodeOfType, mergeRegister } from '@lexical/utils';

const lexicalTheme = {
  paragraph: 'lexical-p',
  heading: {
    h2: 'lexical-h2',
    h3: 'lexical-h3',
  },
  quote: 'lexical-quote',
  list: {
    ul: 'lexical-ul',
    ol: 'lexical-ol',
    listitem: 'lexical-li',
  },
  text: {
    bold: 'lexical-bold',
    italic: 'lexical-italic',
    underline: 'lexical-underline',
    strikethrough: 'lexical-strike',
    code: 'lexical-code',
  },
};

function ToolbarPlugin() {
  const [editor] = useLexicalComposerContext();
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);
  const [isStrike, setIsStrike] = useState(false);
  const [isCode, setIsCode] = useState(false);
  const [blockType, setBlockType] = useState('paragraph');
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const updateToolbar = useCallback(() => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) {
      setIsBold(selection.hasFormat('bold'));
      setIsItalic(selection.hasFormat('italic'));
      setIsUnderline(selection.hasFormat('underline'));
      setIsStrike(selection.hasFormat('strikethrough'));
      setIsCode(selection.hasFormat('code'));

      const anchorNode = selection.anchor.getNode();
      const element =
        anchorNode.getKey() === 'root'
          ? anchorNode
          : anchorNode.getTopLevelElementOrThrow();

      if ($isListNode(element)) {
        const parentList = $getNearestNodeOfType(anchorNode, ListNode);
        setBlockType(parentList ? parentList.getListType() : element.getListType());
      } else if ($isHeadingNode(element)) {
        setBlockType(element.getTag());
      } else {
        setBlockType(element.getType());
      }
    }
  }, []);

  useEffect(() => {
    return mergeRegister(
      editor.registerUpdateListener(({ editorState }) => {
        editorState.read(() => {
          updateToolbar();
        });
      }),
      editor.registerCommand(
        CAN_UNDO_COMMAND,
        (payload) => {
          setCanUndo(payload);
          return false;
        },
        COMMAND_PRIORITY_CRITICAL
      ),
      editor.registerCommand(
        CAN_REDO_COMMAND,
        (payload) => {
          setCanRedo(payload);
          return false;
        },
        COMMAND_PRIORITY_CRITICAL
      )
    );
  }, [editor, updateToolbar]);

  const formatHeading = (tag) => {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        if (blockType === tag) {
          $setBlocksType(selection, () => $createParagraphNode());
        } else {
          $setBlocksType(selection, () => $createHeadingNode(tag));
        }
      }
    });
  };

  const formatQuote = () => {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        if (blockType === 'quote') {
          $setBlocksType(selection, () => $createParagraphNode());
        } else {
          $setBlocksType(selection, () => $createQuoteNode());
        }
      }
    });
  };

  const toggleBulletList = () => {
    if (blockType === 'bullet') {
      editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined);
    } else {
      editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined);
    }
  };

  const toggleNumberList = () => {
    if (blockType === 'number') {
      editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined);
    } else {
      editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined);
    }
  };

  return (
    <div className="lexical-toolbar" role="toolbar" aria-label="Định dạng ghi chú">
      <div className="lexical-toolbar-group">
        <button
          type="button"
          className={`lexical-tool-btn ${isBold ? 'active' : ''}`}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'bold')}
          title="In đậm (Ctrl+B)"
        >
          <i className="fa-solid fa-bold"></i>
        </button>
        <button
          type="button"
          className={`lexical-tool-btn ${isItalic ? 'active' : ''}`}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'italic')}
          title="In nghiêng (Ctrl+I)"
        >
          <i className="fa-solid fa-italic"></i>
        </button>
        <button
          type="button"
          className={`lexical-tool-btn ${isUnderline ? 'active' : ''}`}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'underline')}
          title="Gạch chân (Ctrl+U)"
        >
          <i className="fa-solid fa-underline"></i>
        </button>
        <button
          type="button"
          className={`lexical-tool-btn ${isStrike ? 'active' : ''}`}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'strikethrough')}
          title="Gạch ngang"
        >
          <i className="fa-solid fa-strikethrough"></i>
        </button>
        <button
          type="button"
          className={`lexical-tool-btn ${isCode ? 'active' : ''}`}
          onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'code')}
          title="Đánh dấu công thức / từ khóa"
        >
          <i className="fa-solid fa-code"></i>
        </button>
      </div>

      <span className="lexical-toolbar-divider" />

      <div className="lexical-toolbar-group">
        <button
          type="button"
          className={`lexical-tool-btn ${blockType === 'h2' ? 'active' : ''}`}
          onClick={() => formatHeading('h2')}
          title="Tiêu đề lớn (H2)"
        >
          <span style={{ fontWeight: 800, fontSize: '0.76rem' }}>H2</span>
        </button>
        <button
          type="button"
          className={`lexical-tool-btn ${blockType === 'h3' ? 'active' : ''}`}
          onClick={() => formatHeading('h3')}
          title="Tiêu đề nhỏ (H3)"
        >
          <span style={{ fontWeight: 800, fontSize: '0.76rem' }}>H3</span>
        </button>
        <button
          type="button"
          className={`lexical-tool-btn ${blockType === 'bullet' ? 'active' : ''}`}
          onClick={toggleBulletList}
          title="Danh sách gạch đầu dòng"
        >
          <i className="fa-solid fa-list-ul"></i>
        </button>
        <button
          type="button"
          className={`lexical-tool-btn ${blockType === 'number' ? 'active' : ''}`}
          onClick={toggleNumberList}
          title="Danh sách đánh số"
        >
          <i className="fa-solid fa-list-ol"></i>
        </button>
        <button
          type="button"
          className={`lexical-tool-btn ${blockType === 'quote' ? 'active' : ''}`}
          onClick={formatQuote}
          title="Trích dẫn / Lưu ý quan trọng"
        >
          <i className="fa-solid fa-quote-left"></i>
        </button>
      </div>

      <span className="lexical-toolbar-divider" />

      <div className="lexical-toolbar-group">
        <button
          type="button"
          className="lexical-tool-btn"
          disabled={!canUndo}
          onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)}
          title="Hoàn tác (Ctrl+Z)"
        >
          <i className="fa-solid fa-rotate-left"></i>
        </button>
        <button
          type="button"
          className="lexical-tool-btn"
          disabled={!canRedo}
          onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)}
          title="Làm lại (Ctrl+Y)"
        >
          <i className="fa-solid fa-rotate-right"></i>
        </button>
      </div>

      <span className="lexical-badge">Lexical Rich Text</span>
    </div>
  );
}

// Đồng bộ nội dung HTML hoặc Plain-text từ bên ngoài vào Lexical khi bấm Sửa hoặc Reset sau khi Lưu
function ExternalContentSyncPlugin({ externalContent, syncVersion }) {
  const [editor] = useLexicalComposerContext();
  const lastVersionRef = useRef(-1);

  useEffect(() => {
    if (syncVersion === lastVersionRef.current) return;
    lastVersionRef.current = syncVersion;

    editor.update(() => {
      const root = $getRoot();
      root.clear();

      const raw = (externalContent || '').trim();
      if (!raw) {
        root.append($createParagraphNode());
        return;
      }

      const looksLikeHtml = /<\/?[a-z][\s\S]*>/i.test(raw);
      if (looksLikeHtml) {
        const parser = new DOMParser();
        const dom = parser.parseFromString(raw, 'text/html');
        const nodes = $generateNodesFromDOM(editor, dom);
        if (nodes.length > 0) {
          root.append(...nodes);
        } else {
          root.append($createParagraphNode());
        }
      } else {
        const lines = raw.split(/\r?\n/);
        lines.forEach((line) => {
          const p = $createParagraphNode();
          if (line) p.append($createTextNode(line));
          root.append(p);
        });
      }
    });
  }, [editor, externalContent, syncVersion]);

  return null;
}

export default function LexicalNoteEditor({
  initialValue = '',
  syncVersion = 0,
  placeholder = 'Ghi chép các mẫu câu, cấu trúc ngữ pháp quan trọng, từ mới hoặc lưu ý của bài học...',
  onChange,
}) {
  const initialConfig = {
    namespace: 'TLStudentLessonNotes',
    theme: lexicalTheme,
    nodes: [HeadingNode, QuoteNode, ListNode, ListItemNode],
    onError: (err) => console.warn('Lexical error:', err),
  };

  const handleEditorChange = useCallback(
    (editorState, editor) => {
      if (!onChange) return;
      editorState.read(() => {
        const plainText = $getRoot().getTextContent();
        const html = $generateHtmlFromNodes(editor, null);
        onChange({ html, plainText });
      });
    },
    [onChange]
  );

  return (
    <div className="lexical-editor-wrap">
      <LexicalComposer initialConfig={initialConfig}>
        <ToolbarPlugin />
        <div className="lexical-editor-body">
          <RichTextPlugin
            contentEditable={
              <ContentEditable
                id="lesson-note-textarea"
                className="lexical-content-editable"
                aria-label="Trình soạn thảo ghi chú bài học"
              />
            }
            placeholder={<div className="lexical-placeholder">{placeholder}</div>}
            ErrorBoundary={LexicalErrorBoundary}
          />
          <HistoryPlugin />
          <ListPlugin />
          <OnChangePlugin onChange={handleEditorChange} ignoreSelectionChange />
          <ExternalContentSyncPlugin externalContent={initialValue} syncVersion={syncVersion} />
        </div>
      </LexicalComposer>
    </div>
  );
}
