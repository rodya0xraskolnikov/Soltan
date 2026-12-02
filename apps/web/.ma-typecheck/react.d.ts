declare module "react" {
  export type SetStateAction<S> = S | ((previous: S) => S);
  export type Dispatch<A> = (value: A) => void;
  export function useState<S>(initial: S | (() => S)): [S, Dispatch<SetStateAction<S>>];
  export function useMemo<T>(factory: () => T, deps: readonly unknown[]): T;
  export function useCallback<T extends (...args: any[]) => any>(callback: T, deps: readonly unknown[]): T;
  export function useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
}
declare module "react/jsx-runtime" {
  export namespace JSX {
    type Element = any;
    interface IntrinsicAttributes { key?: string | number; }
    interface IntrinsicElements {
      [elementName: string]: any;
      input: { type?: string; checked?: boolean; onChange?: (event: { target: { checked: boolean } }) => void; };
    select: { id?: string; children?: any; className?: string; "aria-label"?: string; value?: string; disabled?: boolean; onChange?: (event: { target: { value: string } }) => void; };
    }
  }
  export function jsx(...args: any[]): any;
  export function jsxs(...args: any[]): any;
  export const Fragment: any;
}
declare namespace JSX {
  interface IntrinsicElements {
    [elementName: string]: any;
    input: { type?: string; checked?: boolean; onChange?: (event: { target: { checked: boolean } }) => void; };
    select: { id?: string; children?: any; className?: string; "aria-label"?: string; value?: string; disabled?: boolean; onChange?: (event: { target: { value: string } }) => void; };
  }
}
