import rangi from 'comark/plugins/rangi'
import { CODE_THEME } from '../../../../shared/utils/code-theme.ts'

/**
 * Syntax highlighting for every code fence.
 */
export const highlightPlugin = rangi({
  theme: CODE_THEME,
  lineNumbers: true
})
