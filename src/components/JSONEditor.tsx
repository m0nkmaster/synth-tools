import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/editor/editor.api.js';
import 'monaco-editor/language/json/monaco.contribution.js';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import JSONWorker from 'monaco-editor/language/json/json.worker.js?worker';

// Bundle the editor and workers so the lockfile also controls browser dependencies.
self.MonacoEnvironment = {
  getWorker: (_id, label) => label === 'json' ? new JSONWorker() : new EditorWorker(),
};
loader.config({ monaco });

interface JSONEditorProps {
  value: string;
  onChange: (value: string) => void;
  onValidationError?: (errors: string[]) => void;
  height?: string;
}

export function JSONEditor({ value, onChange, onValidationError, height = '600px' }: JSONEditorProps) {
  return (
    <Editor
      height={height}
      defaultLanguage="json"
      value={value}
      onChange={value => { if (value !== undefined) onChange(value); }}
      onValidate={markers => onValidationError?.(markers.filter(marker => marker.severity === 8).map(marker => marker.message))}
      theme="vs-dark"
      options={{
        minimap: { enabled: false },
        fontSize: 13,
        lineNumbers: 'on',
        scrollBeyondLastLine: false,
        automaticLayout: true,
        tabSize: 2,
        formatOnPaste: true,
        formatOnType: true,
      }}
    />
  );
}
