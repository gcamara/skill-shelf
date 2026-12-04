---
name: check-accessibility
description: Use when you change or add a web UI element such as a form, button, dialog, menu or page layout. Runs a short accessibility pass on the change. Do not use as a full audit of a site or for native mobile apps.
---

# Check accessibility

A short pass on the part of the interface you changed. It takes a few minutes and catches the problems that block people most often.

## 1. Use the right element

- A thing that does something is a `<button>`. A thing that goes somewhere is an `<a href>`. Do not put a click handler on a `<div>`.
- Use real headings in order (`h1`, then `h2`), lists for lists and `<label>` for form fields.
- Add ARIA only when no native element does the job. A wrong ARIA role is worse than none.

## 2. Operate it with the keyboard only

1. Put the mouse aside and press Tab through the changed area.
2. Every interactive element must receive focus, in a sensible order, and the focus outline must be visible.
3. Enter or Space must activate buttons. Escape must close dialogs and menus.
4. Focus must never be trapped, except inside an open modal dialog. When a dialog closes, focus returns to the element that opened it.

## 3. Names and text alternatives

- Every control has an accessible name. An icon-only button needs an `aria-label` or visually hidden text.
- Every image that carries meaning has `alt` text that says what it shows. A decorative image has `alt=""`.
- Each form field has a visible label, not only a placeholder. Error messages are tied to their field and say how to fix the problem.

## 4. Color and size

- Text contrast is at least 4.5 to 1 against its background (3 to 1 for large text). Check it with a contrast tool instead of by eye.
- Color is never the only signal. An error needs text or an icon as well as red.
- Zoom the page to 200 percent. Nothing may be cut off or overlap, and nothing may need horizontal scrolling.
- Click and tap targets are at least 24 by 24 CSS pixels.

## 5. Motion and changes

- Respect `prefers-reduced-motion` for animation.
- Content that appears without a page load, such as a toast or a validation error, is announced to screen readers through a live region.

## Report

List what you checked and what you fixed. If you did not test with a screen reader, say so.
