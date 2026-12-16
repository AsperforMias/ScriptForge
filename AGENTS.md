## Appica UI

- Tailwind CSS 4.3 or later only. Do NOT create a `tailwind.config.js`; v4 config lives in CSS via `@theme`.
- Scan the library for class names: `@source '../node_modules/@appica/ui-react/dist';` in the stylesheet that imports Tailwind.
- React 19 is a hard requirement. No `forwardRef`.
- Import from the subpath, one component per import: `import { Button } from '@appica/ui-react/button'`.
- Never write hex colors, px radii, or duration literals. Use role-based tokens such as `bg-background-muted`, `text-foreground-intense`, `border-border-strong`, `var(--radius-md)`.
- `bg-background-soft` is translucent; pair it with `backdrop-blur-*` where content shows through. Use opaque tokens (`bg-background`, `bg-background-muted`) when content must be hidden.
- Never write hue-based utilities (`bg-gray-100`, `text-slate-600`). Use role tokens.
- Prefer v4 variant syntax (`*:`, `**:`, `data-*:`, `not-*:`) over arbitrary selectors.
- Never put `:has()` on `html`, `:root` or `body`.
- Links styled as buttons use `buttonVariants(...)`, not `Button render={<a/>}`.
- Put `className` overrides on the wrapper component, not the element passed to `render`.
- Do not hand-roll a component that exists in Appica UI. Check https://appica.dev/ui/react/llms.txt.
- Docs pages are markdown: append `.md` to any URL.
