export type DefaultLoadingProp = 'loading';
export type LoadingState<K extends string = DefaultLoadingProp> = {
  [k in K]?: boolean;
};
