import { BaseBoxShapeUtil, HTMLContainer, T, type TLBaseShape } from 'tldraw'

// Boards created by the initial iframe prototype may contain expired blob URLs.
declare module 'tldraw' {
  interface TLGlobalShapePropsMap {
    pdf: { w: number; h: number; url: string }
  }
}
type OldPdf = TLBaseShape<'pdf', { w: number; h: number; url: string }>
export class OldPdfShape extends BaseBoxShapeUtil<OldPdf> {
  static override type = 'pdf' as const
  static override props = { w: T.number, h: T.number, url: T.string }
  getDefaultProps() { return { w: 600, h: 800, url: '' } }
  component() {
    return <HTMLContainer className="expired">This prototype PDF link has expired. Import the original PDF again.</HTMLContainer>
  }
  getIndicatorPath(shape: OldPdf) {
    const path = new Path2D()
    path.rect(0, 0, shape.props.w, shape.props.h)
    return path
  }
}
