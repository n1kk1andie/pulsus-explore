import type { ReactNode } from "react";

/** One part of a Read more page: its heading and its body. The page shows each under its heading; the app's Settings
 *  view shows each as a section of its own, closed until opened (components/ReadMore.tsx). */
export type ReadSection = { id: string; title: ReactNode; body: ReactNode };
/** A whole Read more page's content: an opening, its sections, and a closing line. */
export type ReadContent = { intro: ReactNode; sections: ReadSection[]; foot?: ReactNode };
