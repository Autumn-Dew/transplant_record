<template>
  <div class="guide-body">
    <nav aria-label="使用说明目录">
      <button v-for="(chapter, index) in chapters" :key="chapter.title" type="button"
        aria-controls="guide-article" :aria-current="index === current ? 'true' : undefined"
        @click="select(index)">{{ chapter.title }}</button>
    </nav>
    <article id="guide-article" ref="article" tabindex="0" aria-labelledby="guide-title">
      <h4 id="guide-title">{{ chapters[current].title }}</h4>
      <ol class="guide-steps">
        <li v-for="topic in chapters[current].topics" :key="topic.title">
          <strong>{{ topic.title }}</strong>
          <p v-for="paragraph in topic.paragraphs" :key="paragraph">{{ paragraph }}</p>
        </li>
      </ol>
    </article>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import guide from '../../docs/user-guide.md?raw'

// 仓库和离线说明共用一份正文。二级标题分章，三级标题分步骤，正文只渲染纯文本。
const chapters = guide.split(/^## /m).slice(1).map(section => {
  const [title, ...parts] = section.split(/^### /m)
  const topics = parts.map(part => {
    const [heading, ...paragraphs] = part.trim().split(/\r?\n\s*\r?\n/)
    return { title: heading, paragraphs }
  })
  return { title: title.trim(), topics }
})
const current = ref(0)
const article = ref(null)
function select(index) {
  current.value = index
  article.value.scrollTop = 0
}
</script>

<style scoped>
.guide-body { display: flex; flex-direction: column; flex: 1; min-height: 0; }
nav {
  display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 6px;
  padding: 12px var(--drawer-pad); border-bottom: 1px solid var(--drawer-rule);
}
button {
  cursor: pointer; color: var(--text-primary); background: var(--bg-secondary);
  border: 1px solid var(--rule-soft); font: inherit; font-size: 13px; min-height: 34px;
}
button:hover { border-color: var(--text-primary); }
button[aria-current] {
  color: var(--accent-ink); background: var(--accent); font-weight: 700; border-color: var(--accent);
}
article { padding: 16px var(--drawer-pad); min-height: 0; flex: 1; overflow-y: auto; scrollbar-width: thin; user-select: text; }
article:focus-visible, button:focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
h4 { margin: 0; padding: 7px 10px; font-size: 15px; border-left: 3px solid var(--accent); background: var(--drawer-tint); }
.guide-steps { list-style: none; margin: 0; padding: 0; counter-reset: guide; }
li { position: relative; padding: 16px 0 16px 40px; counter-increment: guide; }
li + li { border-top: 1px solid var(--rule-soft); }
li::before {
  content: counter(guide, decimal-leading-zero); position: absolute; left: 0; top: 16px;
  padding: 3px 6px; font: 700 12px/1.4 var(--font-mono);
  background: var(--text-primary); color: var(--surface-raised);
}
strong { font-size: 14px; line-height: 1.6; }
p { margin: 5px 0 0; font-size: 13px; line-height: 1.75; overflow-wrap: anywhere; }
</style>
