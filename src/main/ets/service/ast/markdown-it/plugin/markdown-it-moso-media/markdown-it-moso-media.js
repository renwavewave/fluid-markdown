// Copyright 2025 The Fluidmarkdown Authors. All rights reserved.
// Use of this source code is governed by a Apache 2.0 license that can be
// found in the LICENSE file.

/**
 * markdown-it plugin for custom media syntax:
 *   !@image`url`{width=1240 height=775 size=200097}
 *   !@video`url`{width=640 height=480 duration=255 poster=https%3A%2F%2F... size=34076643}
 *   !@audio`url`{duration=60 size=1024 poster=https%3A%2F%2F...}
 *   !@xxx`url`{...}  → unsupported type
 */

// match: !@type`url`{attrs}  — type can be any word, we classify later
const MEDIA_RE = /^!@(\w+)`([^`]+)`(?:\{([^}]*)\})?/;

// match: !@type[title](url){attrs}  — bracket syntax (compatible with project)
const MEDIA_BRACKET_RE = /^!@(\w+)\[([^\]]*)\]\(([^)]+)\)(?:\{([^}]*)\})?/;

// supported media types
const SUPPORTED_TYPES = new Set(["image", "video", "audio"]);

function parseAttrs(str) {
  const attrs = {};
  if (!str) return attrs;
  const re = /(\w+)=([^\s]+)/g;
  let m;
  while ((m = re.exec(str)) !== null) {
    attrs[m[1]] = m[2];
  }
  return attrs;
}

function media_plugin(md) {
  // Register before "backticks" so the `url` isn't consumed as inline code
  md.inline.ruler.before("backticks", "moso_media", function (state, silent) {
    const src = state.src;
    const start = state.pos;
    const max = state.posMax;

    // check prefix "!@"
    if (src.charCodeAt(start) !== 0x21 /* ! */) return false;
    if (start + 1 >= max) return false;
    if (src.charCodeAt(start + 1) !== 0x40 /* @ */) return false;

    // try bracket syntax first: !@type[title](url){attrs}
    let match = MEDIA_BRACKET_RE.exec(src.slice(start, max));
    let title = '';
    if (match) {
      title = match[2];  // [title]
    } else {
      // fall back to backtick syntax: !@type`url`{attrs}
      match = MEDIA_RE.exec(src.slice(start, max));
    }
    if (!match) return false;

    if (!silent) {
      const mediaType = match[1];   // "image" | "video" | "audio" | other
      const url = match[3] ?? match[2];  // bracket: match[3], backtick: match[2]
      const attrs = parseAttrs(match[4] ?? match[3]);

      // decode URL-encoded values (poster URLs are often percent-encoded)
      for (const key in attrs) {
        try {
          attrs[key] = decodeURIComponent(attrs[key]);
        } catch (e) {
          // keep original if decode fails
        }
      }

      // token type: moso_image / moso_video / moso_audio / moso_unsupported
      const tokenType = SUPPORTED_TYPES.has(mediaType)
        ? "moso_" + mediaType
        : "moso_unsupported";

      const token = state.push(tokenType, "", 0);
      token.markup = "!@" + mediaType;
      token.content = url;
      token.meta = { url: url, attrs: attrs, mediaType: mediaType, title: title };
    }

    state.pos = start + match[0].length;
    return true;
  });
}

export { media_plugin as default };
