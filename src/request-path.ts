const PATH_SEPARATORS = /[\\/]/

const STEP_THAT_LEAVES_THE_PATH = /^(?:\.|%2e){0,2}$/i

export const pathThatStaysPut = (path: string): string => {
  const steps = path.split(PATH_SEPARATORS).slice(1)
  if (steps.some(step => STEP_THAT_LEAVES_THE_PATH.test(step))) {
    throw new TypeError('Pushary: an id must not be empty, "." or "..". Nothing was sent.')
  }
  return path
}
