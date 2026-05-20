const ALLOWED_TAGS = [
  'circle', 'rect', 'path', 'line', 'polygon', 'polyline', 'ellipse',
  'g', 'defs', 'linearGradient', 'radialGradient', 'stop',
];

const ALLOWED_ATTR = [
  'cx', 'cy', 'r', 'rx', 'ry',
  'd',
  'x', 'y', 'x1', 'y1', 'x2', 'y2',
  'width', 'height',
  'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray',
  'opacity', 'fill-opacity', 'stroke-opacity',
  'transform',
  'offset', 'points',
  'clip-path',
  'id', 'class',
];

const ALLOWED_TAG_LOOKUP = new Map(ALLOWED_TAGS.map((tag) => [tag.toLowerCase(), tag]));
const ALLOWED_ATTR_LOOKUP = new Set(ALLOWED_ATTR.map((attr) => attr.toLowerCase()));

// Pre-strip structural elements before the whitelist pass so wrappers cannot
// smuggle executable SVG content through otherwise-valid descendants.
function prestripForbidden(raw: string): string {
  return raw
    // Self-closing or with content
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^/>]*\/>/gi, '')
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<foreignObject\b[^/>]*\/>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<iframe\b[^/>]*\/>/gi, '')
    .replace(/<use\b[^>]*>[\s\S]*?<\/use>/gi, '')
    .replace(/<use\b[^/>]*\/>/gi, '')
    .replace(/<image\b[^>]*>[\s\S]*?<\/image>/gi, '')
    .replace(/<image\b[^/>]*\/>/gi, '')
    // Also strip bare <a> that could wrap malicious content
    .replace(/<a\b[^>]*>/gi, '')
    .replace(/<\/a>/gi, '');
}

export function sanitizeSVGShapes(raw: string): string {
  const prestripped = prestripForbidden(raw);
  return prestripped
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<![^>]*>/g, '')
    .replace(/<\/?([A-Za-z][\w:-]*)([^>]*)>/g, (match, rawTag: string, rawAttrs: string) => {
      const canonicalTag = ALLOWED_TAG_LOOKUP.get(rawTag.toLowerCase());
      if (!canonicalTag) return '';

      if (match.startsWith('</')) {
        return `</${canonicalTag}>`;
      }

      const attrs = sanitizeAttributes(rawAttrs);
      const closing = /\/\s*>$/.test(match) ? ' /' : '';
      return `<${canonicalTag}${attrs}${closing}>`;
    })
    .trim();
}

function sanitizeAttributes(rawAttrs: string): string {
  const attrs: string[] = [];
  const attrPattern = /([A-Za-z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  for (const match of rawAttrs.matchAll(attrPattern)) {
    const rawName = match[1];
    const name = rawName.toLowerCase();
    if (!ALLOWED_ATTR_LOOKUP.has(name) || name.startsWith('on')) continue;

    const value = match[2] ?? match[3] ?? match[4];
    if (value === undefined || !isSafeAttributeValue(value)) continue;

    attrs.push(`${name}="${escapeAttributeValue(value)}"`);
  }

  return attrs.length > 0 ? ` ${attrs.join(' ')}` : '';
}

function isSafeAttributeValue(value: string): boolean {
  const normalized = decodeAttributeEntities(value).replace(/[\u0000-\u001F\u007F\s]+/g, '').toLowerCase();
  if (normalized.includes('javascript:') || normalized.includes('data:')) return false;
  if (/url\(["']?(?:https?:|javascript:|data:)/i.test(normalized)) return false;
  return true;
}

function decodeAttributeEntities(value: string): string {
  return value.replace(/&#(x[0-9a-f]+|\d+);?/gi, (_, rawCode: string) => {
    const radix = rawCode.toLowerCase().startsWith('x') ? 16 : 10;
    const body = radix === 16 ? rawCode.slice(1) : rawCode;
    const codePoint = Number.parseInt(body, radix);
    if (!Number.isFinite(codePoint)) return '';
    try {
      return String.fromCodePoint(codePoint);
    } catch {
      return '';
    }
  });
}

function escapeAttributeValue(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
