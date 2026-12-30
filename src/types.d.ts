// Classic JSX runtime (window.SP_REACT.createElement) needs a global JSX namespace:
// @types/react 19 moved it into the React namespace, so declare the bits we use here.
declare global {
  namespace JSX {
    interface ElementChildrenAttribute {
      children: {};
    }
    interface IntrinsicAttributes {
      key?: string | number | null | undefined;
    }
    interface IntrinsicElements {
      [elemName: string]: any;
    }
  }
}

export {};