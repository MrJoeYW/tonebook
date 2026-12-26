declare module '*.mdx' {
  import type { ComponentType } from 'react'
  import type { LessonMeta, MdxComponentMap } from './types'

  export const meta: LessonMeta
  const MDXContent: ComponentType<{ components?: MdxComponentMap }>
  export default MDXContent
}
