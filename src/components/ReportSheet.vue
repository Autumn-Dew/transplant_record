<template>
  <div class="rp-sheet" @paste="onPaste">
    <div class="local-toolbar rp-toolbar" :class="{ 'has-task': selectedTask }">
      <!-- 上半：所有按钮并排一行 -->
      <div class="rp-toolbar-buttons">
        <button class="rc-global-btn" :disabled="!!busy" @click="exportImage(false)">{{ busy === 'export' ? '导出中…' : templateText('btnExport', '导出图片') }}</button>
        <button class="rc-global-btn" :disabled="!!busy" @click="exportImage(true)">{{ busy === 'copy' ? '复制中…' : templateText('btnCopy', '复制到剪切板') }}</button>
        <span v-if="lastError" class="rp-export-err">{{ lastError }}</span>
        <button
          class="rc-global-btn rp-confirm-btn"
          data-sfx-overcharge
          :disabled="!selectedTask || selectedConfirmedToday"
          :style="getConfirmStyle()"
          :title="confirmBtnTitle"
          @click="handleConfirm"
        >{{ confirmBtnText }}</button>
        <button class="rc-global-btn" @click="resetAll">{{ templateText('btnReset', '重置') }}</button>
        <span class="rp-look-btn"><button class="rc-global-btn" :title="'每日汇报的主题与背景（当前：' + reportTheme.label + ' / ' + reportBg.label + '）'" @click="stylePanelOpen = true">{{ templateText('btnAppearance', '外观') }}</button></span>
        <button class="rc-global-btn" title="编辑日报模板（临时修改，可存为全局预设）" @click="templatePanelOpen = true">{{ templateText('btnTemplate', '模板') }}</button>
        <button v-if="copyTextEnabled" class="rc-global-btn" title="把当天日报拼成一段文字（发微信/QQ 用）" @click="copyTextReport">复制文字</button>
        <!-- 托管进度：放在按钮右侧 -->
        <span v-if="taskProgress" class="rp-progress" :class="taskProgress.due ? ['is-due', taskProgress.dueLevel] : null" :title="taskProgress.title">
          <span class="rp-progress-text">{{ taskProgress.text }}</span>
          <span class="rp-progress-bar">
            <span
              v-for="n in SEGMENT_TOTAL"
              :key="n"
              class="rp-progress-seg"
              :class="{ on: n <= taskProgress.segments }"
              :style="n <= taskProgress.segments ? { background: taskProgress.color, borderColor: taskProgress.color } : null"
            ></span>
          </span>
        </span>
      </div>

      <!-- 操作反馈：替代 alert，5 秒后自动消失 -->
      <div class="rp-notice-row" v-if="notice">
        <span class="rp-notice">{{ notice }}</span>
      </div>

      <!-- 下半：备注左对齐，提示与日期右对齐 -->
      <div class="rp-toolbar-meta">
      <!-- 备注：和「今天的提示」同款输入框，不带标签；改动立刻写回项目 -->
      <input
        v-if="selectedTask"
        class="rp-note-inp"
        :value="selectedTask.note || ''"
        placeholder="备注…"
        maxlength="80"
        :title="selectedTask.note || '备注会保存到这个项目上'"
        @change="setTaskNote($event.target.value)"
      />
        <span class="rp-toolbar-right">
      <!-- 7 天一排方框：不写字；今天用主题反色显示 -->
      <span class="rp-week-row">
        <!-- 自定义提示：和备注一样，直接点着改（无边框，悬停/聚焦才出现底线） -->
        <input
          class="rp-week-tip-inp"
          :value="weekdayMarks[todayIdx].tip"
          placeholder="今天的提示…"
          maxlength="40"
          title="当天的提示：显示在日期左边"
          @change="setWeekdayTip(todayIdx, $event.target.value)"
        />
        <span
          v-for="i in WEEKDAY_ORDER"
          :key="i"
          class="rp-week-box"
          :class="{ now: i === todayIdx }"
          :title="WEEKDAY_NAMES[i] + (i === todayIdx ? '（今天）' : '')"
        ></span>
      </span>
        </span>
      </div>

    </div>

    <!-- 放在工具栏外，避免主题对工具栏的裁切影响抽屉。 -->
    <ReportTemplatePanel
      v-if="templatePanelOpen"
      :draft="currentTpl"
      :fields="REPORT_TEXT_FIELDS"
      :game-label="currentGameName"
      :game-id="reportGame"
      @close="templatePanelOpen = false"
      @reset="resetTemplate"
    />

    <div class="rp-body">
      <div
      class="rp-wrap"
      ref="wrapRef"
      :class="canvasBgClasses"
      :style="canvasBgStyle"
    >
        <!-- 画布分区：导入的图片按区域切块当底图，分割线画在区域边界上。
             分区层绝对定位铺满（inset: 0）、z-index 落在最底层，不参与排版，
             尺寸也不受主题影响 —— 导出时和画布一起进图。
             外面这层 .rp-inner 只是为了给分区层一个定位基准 + 独立层叠上下文：
             .rp-wrap 自己不设 position，免得改变各主题绝对定位装饰原有的基准。 -->
        <div class="rp-inner" ref="zoneInnerRef">
        <div class="rp-zones" v-if="zoneNodes.length" aria-hidden="true">
          <div v-for="z in zoneNodes" :key="z.id" class="rp-zone" :style="z.style">
            <span v-if="z.dim > 0" class="rp-zone-dim" :style="{ opacity: z.dim / 100 }"></span>
            <span v-if="z.line" class="rp-zone-line" :class="'is-' + z.lineSide" :style="z.lineStyle"></span>
          </div>
        </div>

        <!-- 正文整体抬一层：只在这一层建立层叠上下文，别逐个元素加 z-index ——
             逐个加会把 .rp-meta 变成层叠上下文，日报里的下拉面板
             （position: fixed + 大 z-index）就会被下方的卡片盖住。 -->
        <div class="rp-content">

        <!-- Title -->
        <div class="rp-title-row">
          <div class="rp-title" contenteditable ref="titleRef">{{ titleText }}</div>
          <div class="rp-no-export rp-author-box">
            <span class="rp-author-label">{{ templateText('authorLabel', '汇报人') }}</span>
            <span class="rp-author-name">{{ currentAuthor }}</span>
          </div>
        <div class="rp-game-tabs">
          <!-- 游戏页签：导出图里也要完整显示 —— 当前游戏实心、其它描边，
               所以这里不再挂「导出时隐藏」的标记 -->
          <button
            v-for="g in reportGames"
            :key="g.id"
            :class="{ active: reportGame === g.id }"
            @click="switchGame(g.id)"
          >{{ g.name }}</button>
        </div>
        </div>

        <!-- Hosting period -->
        <div class="rp-meta">
          <span class="rp-no-export" v-if="hostingOptions.length">
            <SelectBox v-model="selectedTaskId" :options="hostingOptions" placeholder="选择托管项目" width="300px" @change="applyTask" />
          </span>
          <span>{{ templateText('metaPrefix', '托管：第') }}</span><input type="number" class="rp-inp rp-num" :value="hostMeta.day" readonly tabindex="-1" title="第几天跟随所选托管项目；要改请到项目详情里改" />
          <span>{{ look.label('metaSlash', '/') }}</span><input type="number" class="rp-inp rp-num" :value="hostMeta.total" readonly tabindex="-1" title="托管天数跟随项目" />
          <span>{{ templateText('metaDaysSuffix', '天（') }}</span><input type="date" class="rp-inp rp-date-sm" :value="hostMeta.start" readonly tabindex="-1" title="开始日跟随项目" />
          <span>{{ look.label('metaDash', '—') }}</span><input type="date" class="rp-inp rp-date-sm" :value="hostMeta.end" readonly tabindex="-1" title="结束日跟随项目" />
          <span>{{ templateText('metaClose', '）') }}</span>
        </div>

        <!-- AK -->
        <!-- 任务卡片：所有游戏共用一套结构；AK / EF / 异环各自多几行专属字段 -->
        <!-- 卡片流：顺序 / 宽度 / 显示与否来自「模板 → 卡片与布局」
             整行卡独占一行，半宽卡相邻两张自动并排（flex-wrap 决定折行，不必写坐标） -->
        <div class="rp-card-flow">
          <div
            v-for="card in currentCards"
            :key="card.id"
            :data-kind="card.kind"
            class="rp-card"
            :class="card.width === 'half' ? 'rp-half' : 'rp-full'"
          >
            <!-- 日常 -->
            <template v-if="card.kind === 'daily'">
              <div class="rp-card-head">{{ templateText('cardDaily', '日常') }}</div>
              <div class="rp-card-body">
                <div class="rp-tasks">
                  <template v-for="(t, i) in currentRows.daily" :key="'d-' + i">
                  <div v-if="t.visible !== false" class="rp-task-row rp-task-grid">
                    <span class="rp-task-label">{{ t.label }}</span>
                    <!-- 倒计时：就一个框。填多少就是今天多少，明天自动少一 -->
                    <span v-if="t.kind === 'countdown'" class="rp-countdown">
                      <input
                        type="number"
                        class="rp-inp rp-cd-inp"
                        :value="cdValueOf(t)"
                        :placeholder="look.label('fill', '填写')"
                        @change="setCountdown(t, $event.target.value)"
                      />
                      <span class="rp-cd-unit">{{ look.label('days', '天') }}</span>
                    </span>
                    <!-- 顺延：两个格子，跨天自动把「变更后」挪成「变更前」 -->
                    <template v-else-if="t.kind === 'roll'">
                      <input
                        :value="rollOf(t).before"
                        class="rp-inp"
                        :placeholder="look.label('before', '变更前')"
                        @input="setRollValue(t, 'before', $event.target.value)"
                      />
                      <input
                        :value="rollOf(t).after"
                        class="rp-inp"
                        :placeholder="look.label('after', '变更后')"
                        @input="setRollValue(t, 'after', $event.target.value)"
                      />
                    </template>
                    <!-- 单次：只在这份日报里有效，切走 / 重开就清空，不写任何存储 -->
                    <input
                      v-else-if="t.kind === 'oneshot'"
                      :value="t.value"
                      class="rp-inp rp-cell-wide"
                      :placeholder="look.label('fill', '填写')"
                      @input="setOneshotValue(t, $event.target.value)"
                    />
                    <template v-else-if="t.kind !== 'text'">
                      <label class="rp-radio"><input type="radio" :name="uid + '_d_' + i" :checked="t.done === true" @change="setRowState('daily', t.label, { done: true })" /><span class="rp-radio-box"></span>{{ look.label('done', '完成') }}</label>
                      <label class="rp-radio"><input type="radio" :name="uid + '_d_' + i" :checked="t.done === false" @change="setRowState('daily', t.label, { done: false })" /><span class="rp-radio-box"></span>{{ look.label('undone', '未完成') }}</label>
                    </template>
                    <input v-else :value="t.value" class="rp-inp rp-cell-wide" :placeholder="look.label('fill', '填写')" @input="setRowState('daily', t.label, { value: $event.target.value })" />
                  </div>
                  </template>

                  <!-- 日常行不再内置：需要就在模板面板「+ 添加任务」自己加，
                       自己加的行同样会落盘，跨天继承。 -->

                </div>
              </div>
            </template>

            <!-- 周常 -->
            <template v-else-if="card.kind === 'weekly'">
              <div class="rp-card-head">{{ templateText('cardWeekly', '周常') }}</div>
              <div class="rp-card-body">
                <div class="rp-tasks">
                  <template v-for="(t, i) in currentRows.weekly" :key="'w-' + i">
                  <div v-if="t.visible !== false" class="rp-task-row rp-task-grid">
                    <span class="rp-task-label">{{ t.label }}</span>
                    <span v-if="t.kind === 'countdown'" class="rp-countdown">
                      <input
                        type="number"
                        class="rp-inp rp-cd-inp"
                        :value="cdValueOf(t)"
                        :placeholder="look.label('fill', '填写')"
                        @change="setCountdown(t, $event.target.value)"
                      />
                      <span class="rp-cd-unit">{{ look.label('days', '天') }}</span>
                    </span>
                    <template v-else-if="t.kind === 'roll'">
                      <input :value="rollOf(t).before" class="rp-inp" :placeholder="look.label('before', '变更前')" @input="setRollValue(t, 'before', $event.target.value)" />
                      <input :value="rollOf(t).after" class="rp-inp" :placeholder="look.label('after', '变更后')" @input="setRollValue(t, 'after', $event.target.value)" />
                    </template>
                    <input
                      v-else-if="t.kind === 'oneshot'"
                      :value="t.value"
                      class="rp-inp rp-cell-wide"
                      :placeholder="look.label('fill', '填写')"
                      @input="setOneshotValue(t, $event.target.value)"
                    />
                    <template v-else-if="t.kind !== 'text'">
                      <label class="rp-radio"><input type="radio" :name="uid + '_w_' + i" :checked="t.done === true" @change="setRowState('weekly', t.label, { done: true })" /><span class="rp-radio-box"></span>{{ look.label('done', '完成') }}</label>
                      <label class="rp-radio"><input type="radio" :name="uid + '_w_' + i" :checked="t.done === false" @change="setRowState('weekly', t.label, { done: false })" /><span class="rp-radio-box"></span>{{ look.label('undone', '未完成') }}</label>
                    </template>
                    <input v-else :value="t.value" class="rp-inp rp-cell-wide" :placeholder="look.label('fill', '填写')" @input="setRowState('weekly', t.label, { value: $event.target.value })" />
                  </div>
                  </template>
                </div>
              </div>
            </template>
            <!-- 今日获取资源（不再有备注列） -->
            <template v-else-if="card.kind === 'resources'">
              <div class="rp-card-head">{{ templateText('cardResources', '今日获取资源') }}</div>
              <div class="rp-card-body">
                <div class="rp-tasks">
                  <div v-for="(r, i) in resources" :key="i" class="rp-task-row rp-task-grid rp-res-row">
                    <input :value="r.label" class="rp-inp rp-res-name" :placeholder="look.label('resource', '资源名')" readonly title="资源名在「模板 → 今日获取资源」里增删" />
                    <input :value="r.before" class="rp-inp" :placeholder="look.label('before', '变更前')" @input="setResState(r.label, { before: $event.target.value })" />
                    <input :value="r.after" class="rp-inp" :placeholder="look.label('after', '变更后')" @input="setResState(r.label, { after: $event.target.value })" />
                  </div>
                </div>
              </div>
            </template>

            <!-- 明日计划 -->
            <template v-else-if="card.kind === 'plan'">
              <div class="rp-card-head">{{ templateText('cardPlan', '明日计划') }}</div>
              <div class="rp-card-body">
                <div class="rp-lines" contenteditable @keydown.enter="onPlanEnter" :ref="setPlanEl">
                  <div></div>
                </div>
              </div>
            </template>

            <!-- 备注 -->
            <template v-else-if="card.kind === 'note'">
              <div class="rp-card-head">{{ templateText('cardNote', '备注') }}</div>
              <div class="rp-card-body">
                <div class="rp-lines" contenteditable :ref="setNoteEl">
                  <div></div>
                </div>
              </div>
            </template>

            <!-- 截图（没有图片时整张卡不占位，见 currentCards） -->
            <template v-else-if="card.kind === 'shots'">
              <div class="rp-card-head">{{ templateText('cardShots', '截图') }}</div>
              <div class="rp-card-body">
                <div class="rp-images">
                  <div v-for="(img, i) in images" :key="i" class="rp-img-wrap">
                    <img :src="img" class="rp-img" />
                    <button class="rp-img-del rp-no-export" @click="images.splice(i, 1)">×</button>
                  </div>
                </div>
              </div>
            </template>

            <!-- 自定义卡片：标题 + 可增删的条目行
                 行类型与内置任务项同一套（按钮 / 文本 / 计时 / 单次 / 顺延），
                 类型在「模板 → 卡片与布局」里点按钮切换，这里只负责填内容。 -->
            <template v-else>
              <div class="rp-card-head">{{ card.title }}</div>
              <div class="rp-card-body">
                <div class="rp-tasks">
                  <template v-for="(line, i) in card.lines" :key="i">
                  <div v-if="line.visible !== false" class="rp-task-row rp-task-grid">
                    <input v-model="line.label" class="rp-inp rp-free-inp" :placeholder="`第 ${i + 1} 行`" />
                    <!-- 计时：填一个数，隔天自动减一 -->
                    <span v-if="line.kind === 'countdown'" class="rp-countdown">
                      <input
                        type="number"
                        class="rp-inp rp-cd-inp"
                        :value="customCountdown(card, i)"
                        :placeholder="look.label('fill', '填写')"
                        @change="setCustomCountdown(card, i, $event.target.value)"
                      />
                      <span class="rp-cd-unit">{{ look.label('days', '天') }}</span>
                    </span>
                    <!-- 顺延：两个格子，跨天自动把「变更后」挪成「变更前」 -->
                    <template v-else-if="line.kind === 'roll'">
                      <input
                        :value="customRoll(card, i).before"
                        class="rp-inp"
                        :placeholder="look.label('before', '变更前')"
                        @input="setCustomRoll(card, i, 'before', $event.target.value)"
                      />
                      <input
                        :value="customRoll(card, i).after"
                        class="rp-inp"
                        :placeholder="look.label('after', '变更后')"
                        @input="setCustomRoll(card, i, 'after', $event.target.value)"
                      />
                    </template>
                    <!-- 单次：只在这份日报里有效，切走 / 重开就清空 -->
                    <input
                      v-else-if="line.kind === 'oneshot'"
                      :value="customOneshot(card, i)"
                      class="rp-inp rp-cell-wide rp-free-inp"
                      :placeholder="look.label('fill', '填写')"
                      @input="setCustomOneshot(card, i, $event.target.value)"
                    />
                    <template v-else-if="line.kind !== 'text'">
                      <label class="rp-radio"><input type="radio" :name="`${uid}_c_${card.id}_${i}`" :checked="customDone(card, i) === true" @change="setCustomRow(card, i, { done: true })" /><span class="rp-radio-box"></span>{{ look.label('done', '完成') }}</label>
                      <label class="rp-radio"><input type="radio" :name="`${uid}_c_${card.id}_${i}`" :checked="customDone(card, i) === false" @change="setCustomRow(card, i, { done: false })" /><span class="rp-radio-box"></span>{{ look.label('undone', '未完成') }}</label>
                    </template>
                    <input v-else :value="customValue(card, i)" class="rp-inp rp-cell-wide rp-free-inp" :placeholder="look.label('fill', '填写')" @input="setCustomRow(card, i, { value: $event.target.value })" />
                  </div>
                  </template>
                </div>
              </div>
            </template>
          </div>
        </div>
        </div><!-- /.rp-content -->
        </div><!-- /.rp-inner -->
      </div>
    </div>

    <!-- 汇报外观 · 侧边弹窗
         版式与「项目详情」窗口一致：右侧抽屉 + pd-head + detail-grid。
         不设底部按钮区，内容一屏放下（无滚动条），点遮罩即可关闭。
         主题与背景分两段，各自独立选择；弹窗只改外观，不碰画布布局与内容。 -->
    <AppearancePanel v-if="stylePanelOpen" title="每日汇报 · 外观" panel-class="rp-look"
      :canvas="wrapRef" :editor="look" :notice="notice"
      @import="importSkin" @export="exportLook" @download="downloadSkinExample"
      @apply-poster="applyPackage(buildReportPoster(), true)" @file="importFile"
      :caption="reportTheme.label + ' / ' + (zonesActive ? '自定义图片' : reportBg.label)"
      @close="stylePanelOpen = false">
      <nav class="look-tabs">
        <button v-for="tab in lookTabs" :key="tab" :aria-pressed="lookTab === tab"
          @click="lookTab = tab">{{ tab }}</button>
      </nav>
      <div class="look-scroll" :key="lookTab">
        <div v-if="lookTab === '内容主题' || lookTab === '画布背景'" class="look-filter">
          <button v-for="tone in ['全部', '浅色', '暗色', '已导入']" :key="tone"
            class="rp-classic-btn" :class="{ active: lookTone === tone }" :aria-pressed="lookTone === tone"
            @click="lookTone = tone">{{ tone }}</button>
        </div>
        <section v-show="lookTab === '内容主题'">
          <p class="detail-section">内容主题 · {{ reportTheme.label }}</p>
          <p class="rp-look-tip">{{ reportTheme.hint }}</p>
          <p class="rp-look-tip" v-if="!visibleThemes.length">没有符合条件的主题</p>
          <div class="rp-look-wrap">
            <div class="rp-look-row">
              <div
                v-for="t in visibleThemes"
                :key="'t-' + t.id"
                class="rp-skin-cell"
              >
                <button
                  class="rp-theme-card"
                  :class="{ active: reportThemeId === t.id }"
                  :aria-pressed="reportThemeId === t.id"
                  :title="`${t.label} · ${t.hint}`"
                  @click="setReportTheme(t.id)"
                >
                  <span class="rp-theme-thumb" :class="`rp-theme-${t.id}`">
                    <span class="rtt-title"></span>
                    <span class="rtt-meta"></span>
                    <span class="rtt-card">
                      <span class="rtt-head"></span>
                      <span class="rtt-body"></span>
                    </span>
                  </span>
                  <span class="rp-opt-row">
                    <span class="rp-opt-name">{{ t.label }}</span>
                    <span class="rp-opt-tone" :class="`tone-${t.tone}`">{{ t.tone === 'dark' ? '暗' : '浅' }}</span>
                  </span>
                </button>
                <button
                  class="rp-skin-del"
                  :title="t.skinId ? '删除这套导入的皮肤（数据一起删掉）' : '从列表里移除这套内置主题（随时可以在下面点「恢复列表」找回）'"
                  @click.stop="removeThemeItem(t)"
                >×</button>
              </div>
            </div>
          </div>

        </section>
        <section v-show="lookTab === '画布背景'">
          <p class="detail-section">画布背景 · {{ reportBg.label }}</p>
          <p class="rp-look-tip" v-if="zonesActive">正在使用自定义图片。关闭「背景图」后会显示所选背景。</p>
          <p class="rp-look-tip" v-else>{{ reportBg.hint }}</p>
          <p class="rp-look-tip" v-if="!visibleBgs.length">没有符合条件的背景</p>
          <div class="rp-look-wrap">
            <div class="rp-look-row">
              <div
                v-for="b in visibleBgs"
                :key="'b-' + b.id"
                class="rp-skin-cell"
              >
                <button
                  class="rp-bg-card"
                  :class="{ active: reportBgId === b.id }"
                  :aria-pressed="reportBgId === b.id"
                  :title="`${b.label} · ${b.hint}`"
                  @click="setReportBg(b.id)"
                >
                  <span
                    class="rp-bg-thumb"
                    :class="b.skinId ? `rp-bg-skin-${b.skinId}` : ''"
                    :style="b.bg ? { background: b.bg } : null"
                  ></span>
                  <span class="rp-opt-row">
                    <span class="rp-opt-name">{{ b.label }}</span>
                    <span class="rp-opt-tone" :class="`tone-${backgroundTone(b)}`">{{ backgroundTone(b) === 'dark' ? '暗' : '浅' }}</span>
                  </span>
                </button>
                <button
                  class="rp-skin-del"
                  :title="b.skinId ? '删除这套导入的皮肤（数据一起删掉）' : '从列表里移除这套内置背景（随时可以在下面点「恢复列表」找回）'"
                  @click.stop="removeBgItem(b)"
                >×</button>
              </div>
            </div>
          </div>
        </section>

        <section v-show="lookTab === '背景图'">
          <p class="detail-section">自定义背景图</p>
          <p class="rp-look-tip">开启后替代画布背景，可分区取景、添加分割线。设置按游戏保存，图片仅保存在本机，不随外观导出。</p>
          <div class="rp-zone-panel">
            <div class="rp-zone-bar">
              <button class="rp-classic-btn" :class="{ active: zonesState.on }" @click="toggleZones">{{ zonesState.on ? '背景图 · 开' : '背景图 · 关' }}</button>
              <button class="rp-classic-btn" @click="pickZoneImages">导入图片素材</button>
              <button class="rp-classic-btn" :disabled="zonesState.zones.length >= MAX_ZONES" @click="addZone">+ 添加区域</button>
              <button class="rp-classic-btn" :class="{ active: zonePanelOpen }" @click="zonePanelOpen = !zonePanelOpen">{{ zonePanelOpen ? '收起设置' : '展开设置' }}</button>
              <span class="rp-zone-usage">{{ zoneUsageText }}</span>
            </div>

            <template v-if="zonePanelOpen">
              <!-- 图库：点一张就指派给当前选中的区域 -->
              <div class="rp-zone-lib" v-if="zoneImages.length">
                <div
                  v-for="img in zoneImages"
                  :key="img.id"
                  class="rp-zone-lib-item"
                  :class="{ active: cropZone && cropZone.imageId === img.id }"
                >
                  <img :src="img.dataUrl" alt="" class="rp-zone-lib-img" :title="'点一下填进「' + (cropZone ? '区域 ' + (zonesState.zones.findIndex(z => z.id === cropZone.id) + 1) : '新区域') + '」'" @click="assignZoneImage(img.id)" />
                  <span class="rp-zone-lib-name" :title="img.name">{{ img.name }}</span>
                  <button class="rp-zone-del" title="删掉这张图" @click.stop="deleteZoneImage(img.id)">×</button>
                </div>
              </div>
              <p class="rp-zone-empty" v-else>还没有图片：点「导入图片素材」，导入后点缩略图就填进当前区域。</p>

              <!-- 区域：点一行选中它，下面只显示选中那行的细节，列表不会越拉越长 -->
              <div class="rp-zone-list" v-if="zonesState.zones.length">
                <div
                  v-for="(z, i) in zonesState.zones"
                  :key="z.id"
                  class="rp-zone-item"
                  :class="{ active: cropZoneId === z.id }"
                  @click="selectZone(z.id)"
                >
                  <div class="rp-zone-item-top">
                    <span class="rp-zone-cap">区域 {{ i + 1 }}</span>
                    <span class="rp-zone-geo">{{ Math.round(z.w) }}% × {{ Math.round(z.h) }}%</span>
                    <span class="rp-zone-src" :title="imageNameOf(z.imageId)">{{ imageNameOf(z.imageId) }}</span>
                    <button class="rp-zone-del" title="删掉这个区域" @click.stop="removeZone(z.id)">×</button>
                  </div>
                  <div class="rp-zone-detail" v-if="cropZoneId === z.id">
                    <div class="rp-zone-sliders">
                      <label>左<input type="range" min="0" max="95" :value="z.x" @input="setZoneRect(z, { x: +$event.target.value })" /><b>{{ Math.round(z.x) }}</b></label>
                      <label>宽<input type="range" min="10" max="100" :value="z.w" @input="setZoneRect(z, { w: +$event.target.value })" /><b>{{ Math.round(z.w) }}</b></label>
                      <label>上<input type="range" min="0" max="95" :value="z.y" @input="setZoneRect(z, { y: +$event.target.value })" /><b>{{ Math.round(z.y) }}</b></label>
                      <label>高<input type="range" min="10" max="100" :value="z.h" @input="setZoneRect(z, { h: +$event.target.value })" /><b>{{ Math.round(z.h) }}</b></label>
                      <label>压暗<input type="range" min="0" max="80" :value="z.dim" @input="setZoneDim(z, +$event.target.value)" /><b>{{ Math.round(z.dim) }}</b></label>
                      <button class="rp-zone-mini" title="这一栏铺满整幅画布" @click.stop="fillZone(z)">铺满</button>
                    </div>
                    <div class="rp-zone-divrow">
                      <span class="rp-zone-cap">分割线</span>
                      <button
                        v-for="s in DIVIDER_OPTIONS"
                        :key="s.value"
                        class="rp-zone-mini"
                        :class="{ on: z.divider.side === s.value }"
                        @click.stop="setDivider(z, { side: s.value })"
                      >{{ s.label }}</button>
                      <input type="range" min="1" max="12" :value="z.divider.width" title="线宽" @input="setDivider(z, { width: +$event.target.value })" />
                      <input type="color" class="rp-zone-color" :value="z.divider.color || '#0878E8'" title="分割线颜色" @input="setDivider(z, { color: $event.target.value })" />
                      <button class="rp-zone-mini" :class="{ on: !z.divider.color }" title="用当前内容主题的主色" @click.stop="setDivider(z, { color: '' })">跟随主题</button>
                    </div>
                  </div>
                </div>
              </div>
              <p class="rp-zone-empty" v-else>还没有区域：点「+ 添加区域」，或直接开「背景图」用一个整幅区域。</p>

              <!-- 取景：图上拖框 / 拖角等比缩放 / 空白处拖出新框，右侧滑块微调 -->
              <div class="rp-crop" v-if="cropZone">
                <div class="rp-crop-stage"
                     ref="cropStageRef"
                     @pointerdown="onCropDown"
                     @pointermove="onCropMove"
                     @pointerup="onCropUp"
                     @pointercancel="onCropUp"
                >
                  <img v-if="cropImage" :src="cropImage.dataUrl" class="rp-crop-img" alt="" draggable="false" />
                  <div v-else class="rp-crop-none">这个区域还没有图片：点上面的缩略图填进来</div>
                  <span class="rp-crop-box" :style="cropBoxStyle" @pointerdown.stop="onCropBoxDown">
                    <span class="rp-crop-handle" @pointerdown.stop="onCropHandleDown"></span>
                  </span>
                </div>
                <div class="rp-crop-side">
                  <span class="rp-zone-cap">铺进区域的效果（等比）</span>
                  <div class="rp-crop-preview" :style="[cropPreviewStyle, { aspectRatio: cropPreviewAspect }]"></div>
                  <label class="rp-crop-row">缩放<input type="range" :min="cropWidthBounds.min" :max="cropWidthBounds.max" :value="cropScaleValue" @input="setCropScale(+$event.target.value)" /></label>
                  <label class="rp-crop-row">水平<input type="range" min="0" :max="cropRangeX" :value="cropShown ? Math.round(cropShown.x) : 0" @input="setCropAxis('x', +$event.target.value)" /></label>
                  <label class="rp-crop-row">垂直<input type="range" min="0" :max="cropRangeY" :value="cropShown ? Math.round(cropShown.y) : 0" @input="setCropAxis('y', +$event.target.value)" /></label>
                  <button class="rp-zone-mini" title="取景回到整张图" @click="resetCrop">整张图</button>
                </div>
              </div>
            </template>
            <p class="rp-zone-empty" v-else>展开设置可以导入图片、切栏、调取景与分割线。</p>
          </div>

        </section>

        <section v-show="lookTab === '周几提示'">
          <p class="detail-section">周几提示</p>
          <p class="rp-look-tip">当天的提示会显示在工具栏右侧，不会出现在导出的汇报中。</p>
          <div class="rp-week-grid">
            <div class="rp-week-item" v-for="i in WEEKDAY_ORDER" :key="i" :class="{ active: i === todayIdx }">
              <span class="rp-week-name">{{ WEEKDAY_NAMES[i] }}</span>
              <input
                class="rp-week-tip"
                :aria-label="WEEKDAY_NAMES[i]"
                :value="weekdayMarks[i].tip"
                placeholder="提示（可空）"
                maxlength="40"
                @input="setWeekdayTip(i, $event.target.value)"
              />
            </div>
          </div>
        </section>
      </div>
      <p v-if="notice" role="status" class="look-notice">{{ notice }}</p>
      <div class="rp-look-foot look-actions">
        <button class="rp-classic-btn" @click="exportLook" title="把当前外观导出成 .json 皮肤包；内置外观也能导出，导出的 CSS 可以直接改">导出外观</button>
        <button class="rp-classic-btn" @click="importSkin" title="选一个 .json 皮肤包导入；导入后可在列表里直接套用或删除">导入皮肤</button>
        <button class="rp-classic-btn" @click="downloadSkinExample" title="将此 JSON 和参考图一同交给 Agent，生成日报皮肤包">下载示例 · Agent</button>
        <BatchGuideButton class="rp-classic-btn" />
        <button
          v-if="hiddenThemes.length || hiddenBgs.length"
          class="rp-classic-btn"
          :title="`把从列表里移除的 ${hiddenThemes.length} 套主题、${hiddenBgs.length} 套背景全部找回来`"
          @click="restoreLookList"
        >恢复列表</button>
        <button
          class="rp-classic-btn"
          :class="{ active: isClassicLook }"
          :title="`${CLASSIC_REPORT_THEME.label} · ${CLASSIC_REPORT_THEME.hint}；背景 ${CLASSIC_REPORT_BG.label}`"
          @click="applyClassicLook"
        >经典外观</button>
      </div>
    </AppearancePanel>
  </div>
</template>

<script setup>
import { useCanvasAppearance } from '@/composables/useCanvasAppearance.js'
import AppearancePanel from '@/components/AppearancePanel.vue'
import BatchGuideButton from '@/components/BatchGuideButton.vue'
import { ref, reactive, computed, watch, onMounted, onUnmounted, nextTick, inject } from 'vue'
import SelectBox from '@/components/SelectBox.vue'
import ReportTemplatePanel from '@/components/ReportTemplatePanel.vue'
import { maskAccount, getDisplayName } from '@/composables/useMask'
import { completeTaskById, localToday } from '@/utils/taskComplete'
import { hostView, hostAlert, hostLeftLabel, isHosting, isClosed } from '@/domain/project.js'
import { percentOf, progressColorByPercent, segmentsByPercent, SEGMENT_TOTAL } from '@/utils/progress.js'
import { projectsRepo, gamesRepo } from '@/data/repos.js'
import { findGame, gameKeyOf, gameNameOf, usableGames } from '@/domain/games.js'
import { reportPresetFor } from '@/domain/report-presets.js'
import { normalizeReportLayout, normalizeRows } from '@/domain/report-layout.js'
import { readReportDrafts, writeReportDrafts, clearReportDraft } from '@/data/report-draft.js'
import { readCountdownMap, writeCountdown, countdownToday } from '@/data/report-countdown.js'
import { readRuntimeMap, writeRuntime } from '@/data/report-runtime.js'
import { REPORT_TEXT_FIELDS, fillReportVars } from '@/domain/report-template.js'
import { updateGame } from '@/services/gameService.js'
import { updateProject, reconcileMissedDays } from '@/services/projectService.js'
import { KEYS, readJSON, writeJSON } from '@/data/storage.js'
import { REPORT_BACKGROUNDS, CLASSIC_REPORT_BG, readReportBg, writeReportBg, findReportBg, bgTone, readHiddenReportBgs, writeHiddenReportBgs } from '@/data/report-backgrounds.js'
import {
  readZoneImages, writeZoneImages, addZoneImage, removeZoneImage, purgeZoneImageRefs,
  fileToZoneImage, zoneImagesChars,
  readZones, writeZones, makeZone, evenZones, zoneBackgroundStyle, dividerStyle, dividerSide,
  cropToBackground, cropAspect, cropWidthRange, normalizeCrop, MAX_ZONES, MAX_ZONE_IMAGES,
} from '@/data/report-zones.js'
import { readWeekdayMarks, writeWeekdayMarks, WEEKDAY_NAMES, WEEKDAY_ORDER, todayWeekday, todayDateText } from '@/data/report-weekday.js'
import { copyText as copyToClipboard } from '@/utils/clipboard.js'
import { readCopyTextEnabled, COPY_BTN_EVENT } from '@/data/report-copy-btn.js'
import { warn } from '@/utils/devlog.js'
import { readSkins, writeSkins, parseSkinPackage, scopeSkinCss, skinThemeClass, skinBgClass, SKIN_CSS_VARS, buildSkinExample, buildReportPoster, REPORT_SKIN_GUIDE } from '@/data/report-skins.js'
import { REPORT_THEMES, CLASSIC_REPORT_THEME, readReportTheme, writeReportTheme, findReportTheme, readHiddenReportThemes, writeHiddenReportThemes } from '@/data/report-themes.js'
import { useConfirmClick, CONFIRM_TIMES } from '@/composables/useConfirmClick.js'
import { APP_SIGN } from '@/data/app-info.js'
import { downloadBlob } from '@/utils/clipboard.js'
import { usePageEnter } from '@/composables/usePageEnter.js'
import { useReportExport } from '@/composables/useReportExport.js'

const emit = defineEmits(['update:label'])

// 本页唯一标识：隔离各页 radio 的 name（避免多页同名互斥）
const uid = 'rs' + Math.random().toString(36).slice(2, 9)

// 入场动画（统一节奏见 composables/usePageEnter）
const { entered } = usePageEnter()

const wrapRef = ref(null)
const titleRef = ref(null)
const planRef = ref(null)
const noteRef = ref(null)
// 卡片现在是按布局循环渲染的，模板里的字符串 ref 会变成数组；
// 用函数 ref 保持「单值」，原有的 planRef.value.innerHTML 之类用法不用改。
function setPlanEl(el) { planRef.value = el || null }
function setNoteEl(el) { noteRef.value = el || null }
const images = ref([])
// 当前日报页签对应的游戏 id；真正的取值由下方的 reportGames watch 校正
const reportGame = ref('')

// 汇报人：在「每日汇报 → 模板 → 汇报人」里改，每个游戏各一份草稿；
// 草稿里没设过就用该游戏的全局预设，都没配则回落到主署名 APP_SIGN。
const currentAuthor = computed(() => {
  const draft = draftFor(reportGame.value)
  const own = draft.author !== undefined ? draft.author : presetOf(reportGame.value).author
  return (own && String(own).trim()) || APP_SIGN
})
// 标题：也走模板文案（每个游戏各一份），{sign} 替换成当前汇报人
// 标题文案依赖「当前草稿的模板文案」，必须放到 tplText / templateText 之后，
// 否则 immediate watch 会在初始化阶段读到未定义变量（TDZ）—— 见下方「标题」段。

// ── 汇报外观：主题（内容皮肤）与背景（画布底层）各自独立持久化，互不改写 ──
// ── 周几标记：工具栏右上角「日期 + 周几」，每一天可配一句提示 ──
const weekdayMarks = ref(readWeekdayMarks())
const todayIdx = todayWeekday()
const todayDate = todayDateText()

// 「复制文字」按钮默认隐藏，在设置里打开才显示
const copyTextEnabled = ref(readCopyTextEnabled())
function onCopyBtnChanged() { copyTextEnabled.value = readCopyTextEnabled() }
onMounted(() => {
  window.addEventListener(COPY_BTN_EVENT, onCopyBtnChanged)
  mountSkinStyles()
  // 画布长宽比随窗口变化：取景框的等比约束要用到它
  if (zoneInnerRef.value && typeof ResizeObserver !== 'undefined') {
    zoneInnerRO = new ResizeObserver(entries => {
      const r = entries[0] && entries[0].contentRect
      if (!r || !(r.width > 0) || !(r.height > 0)) return
      const next = r.width / r.height
      // 变化不到 0.5% 不重算：拖窗口时这里一秒能回调几十次，没必要每次都重排底图
      if (Math.abs(next - canvasRatio.value) / canvasRatio.value < 0.005) return
      canvasRatio.value = next
    })
    zoneInnerRO.observe(zoneInnerRef.value)
  }
})
onUnmounted(() => {
  window.removeEventListener(COPY_BTN_EVENT, onCopyBtnChanged)
  clearSkinStyles()
  if (zoneInnerRO) { zoneInnerRO.disconnect(); zoneInnerRO = null }
  if (cropMoveRaf) { cancelAnimationFrame(cropMoveRaf); cropMoveRaf = 0 }
  flushZones()
})

// ── 纯文字版日报（紧凑版）──
//   抬头一行、任务各一行内联，不用分隔线也不留空行，粘贴到聊天窗口更省屏。
function textOfEl(el) {
  return el && el.textContent ? String(el.textContent).replace(/\s+/g, ' ').trim() : ''
}
function buildTextReport() {
  const game = reportGames.value.find(g => g.id === reportGame.value) || null
  const gameName = (game && game.name) || ''
  const task = hostTask.value
  const lines = []

  // 抬头：日期 · 游戏 · 项目（账号）
  const head = ['【代肝日报】' + todayDate]
  if (gameName) head.push(gameName)
  if (task) {
    const name = getDisplayName(task) || maskAccount(task.account) || ''
    const acc = maskAccount(task.account) || ''
    head.push(acc ? name + '（' + acc + '）' : name)
  }
  lines.push(head.join(' · '))

  // 汇报人 / 托管进度（各一行）
  lines.push('汇报人：' + (currentAuthor.value || '—'))
  if (task) {
    const p = hostView(task, { today: todayRef.value })
    const seg = []
    if (p && p.planned) seg.push('进度 ' + p.completed + '/' + p.planned + ' 次')
    if (p.startDate && p.endDate) seg.push(p.startDate + ' ~ ' + p.endDate)
    if (seg.length) lines.push('托管：' + seg.join(' · '))
  }

  // 任务：每段一行内联，完成打 ✓、未完成打 ✗、文本型给内容
  const inline = (label, rows) => {
    const parts = (rows || [])
      .filter(r => r && r.visible !== false)
      .map(r => (r.kind === 'text' ? r.label + ' ' + (r.value || '—') : r.label + (r.done ? '✓' : '✗')))
    if (parts.length) lines.push(label + '：' + parts.join(' '))
  }
  inline('日常', currentRows.value.daily)
  inline('周常', currentRows.value.weekly)

  // 游戏专属项并进同一行
  const extra = []
  const pushExtra = (v, label) => {
    if (v !== '' && v != null) extra.push(label + ' ' + v)
  }
  // 倒计时行：进度里带上「标签 N天」（值按托管项目取）
  for (const row of currentRows.value.daily || []) {
    if (row && row.kind === 'countdown' && row.visible !== false) {
      const v = cdValueOf(row)
      if (v !== '' && v != null) extra.push(row.label + ' ' + v + '天')
    }
  }
  if (extra.length) lines.push('进度：' + extra.join(' · '))

  // 今日获取：A 1200→1500 · B 80→120
  const res = (resources.value || [])
    .filter(r => r && r.label)
    .map(r => {
      const before = r.before === '' || r.before == null ? '—' : r.before
      const after = r.after === '' || r.after == null ? '—' : r.after
      return r.label + ' ' + before + '→' + after
    })
  if (res.length) lines.push('今日获取：' + res.join(' · '))

  // 计划 / 备注：有内容才出，且各占一行
  const plan = textOfEl(planRef.value)
  if (plan) lines.push('明日计划：' + plan)
  const note = textOfEl(noteRef.value)
  if (note) lines.push('备注：' + note)

  lines.push('—— ' + (currentAuthor.value || APP_SIGN))
  return lines.join('\n').trim()
}
async function copyTextReport() {
  try { await copyToClipboard(buildTextReport()) } catch (e) { warn('report:copyText', e) }
}
const todayWeekName = WEEKDAY_NAMES[todayIdx] || ''
// 今天那天的自定义提示：显示在七个方框左边
const weekdayTip = computed(() => (weekdayMarks.value[todayIdx] || {}).tip || '')
function patchWeekday(i, patch) {
  const next = { ...weekdayMarks.value, [i]: { ...(weekdayMarks.value[i] || {}), ...patch } }
  weekdayMarks.value = writeWeekdayMarks(next)
}
function setWeekdayTip(i, v) { patchWeekday(i, { tip: String(v || '') }) }

// ── 导入的自定义皮肤 ──
// 每套皮肤 = 一套主题 + 一套背景，CSS 在挂载时注入 <style>，删除时一起摘掉。
const customSkins = inject('reportSkinLibrary', () => ref(readSkins()), true)
const skinStyles = new Map()
function clearSkinStyles() {
  skinStyles.forEach(el => el.remove())
  skinStyles.clear()
}
function mountSkinStyles() {
  clearSkinStyles()
  for (const k of customSkins.value) {
    if (k.theme && k.theme.css) {
      const el = document.createElement('style')
      el.setAttribute('data-report-skin', 'theme:' + k.id)
      // 皮肤里写什么就是什么：标题栏背景、底部粗线都交给作者自己决定。
      // 系统只在「导出的模板 / 示例」里默认给 --rt-title-bg: transparent，
      // 不在这里做任何强制覆盖。
      el.textContent = scopeSkinCss(k.theme.css, skinThemeClass(k.id))
      document.head.appendChild(el)
      skinStyles.set('theme:' + k.id, el)
    }
    if (k.background && k.background.css) {
      const el = document.createElement('style')
      el.setAttribute('data-report-skin', 'bg:' + k.id)
      const cls = skinBgClass(k.id)
      // 背景皮肤只做「底层」：伪元素一律压到 z-index 0，哪怕作者写了更高的值。
      // 画布内容层（.rp-inner）固定在它之上，标题栏与游戏页签永远可读 ——
      // 否则一份用 ::before 铺满画布的皮肤会把标题和页签吞掉。
      const guard = `\n.${cls}.${cls}::before,\n.${cls}.${cls}::after { z-index: 0 !important; }\n`
      el.textContent = scopeSkinCss(k.background.css, cls) + guard
      document.head.appendChild(el)
      skinStyles.set('bg:' + k.id, el)
    }
  }
}
// 皮肤被导入 / 删除后重新注入
watch(customSkins, () => mountSkinStyles(), { deep: true })

// 自定义主题 / 背景转成与内置预设同样的形状，id 前缀 skin- 让类名对上 rp-theme-skin-<id>
const customThemes = computed(() => customSkins.value.filter(k => k.theme).map(k => ({
  id: 'skin-' + k.id, label: k.theme.label, tone: k.theme.tone,
  hint: '导入的皮肤「' + k.name + '」', family: 'custom', skinId: k.id,
})))
const customBgs = computed(() => customSkins.value.filter(k => k.background).map(k => ({
  id: 'skin-' + k.id, label: k.background.label, tone: k.background.tone,
  hint: '导入的皮肤「' + k.name + '」', bg: '', skinId: k.id,
})))
// 从列表里移除掉的内置主题 / 背景：只影响这份候选列表，主题与背景本身的数据不动
const hiddenThemes = ref(readHiddenReportThemes())
const hiddenBgs = ref(readHiddenReportBgs())
const allThemes = computed(() => [
  ...REPORT_THEMES.filter(t => !hiddenThemes.value.includes(t.id)),
  ...customThemes.value,
])
const allBgs = computed(() => [
  ...REPORT_BACKGROUNDS.filter(b => !hiddenBgs.value.includes(b.id)),
  ...customBgs.value,
])
// 「列表里移除」只作用于内置那几套；导入的皮肤是真删除（数据一起删）
function removeThemeItem(t) {
  if (!t) return
  if (t.skinId) { removeSkin(t.skinId); return }
  hiddenThemes.value = writeHiddenReportThemes([...hiddenThemes.value, t.id])
  if (reportThemeId.value === t.id) setReportTheme(CLASSIC_REPORT_THEME.id)
  flashNotice('已从列表移除「' + t.label + '」，可点「恢复列表」找回来')
}
function removeBgItem(b) {
  if (!b) return
  if (b.skinId) { removeSkin(b.skinId); return }
  hiddenBgs.value = writeHiddenReportBgs([...hiddenBgs.value, b.id])
  if (reportBgId.value === b.id) setReportBg(CLASSIC_REPORT_BG.id)
  flashNotice('已从列表移除「' + b.label + '」，可点「恢复列表」找回来')
}
function restoreLookList() {
  hiddenThemes.value = writeHiddenReportThemes([])
  hiddenBgs.value = writeHiddenReportBgs([])
  flashNotice('外观列表已恢复全部内置主题与背景')
}

// 外观按游戏分开存：切游戏时重新读该游戏上次选的那套
const reportBgId = ref(readReportBg())
const reportBg = computed(() => customBgs.value.find(b => b.id === reportBgId.value) || findReportBg(reportBgId.value) || CLASSIC_REPORT_BG)
const reportThemeId = ref(readReportTheme())
// 自定义皮肤优先：findReportTheme 对 skin- id 会回落到经典，必须先查自定义表
const reportTheme = computed(() => customThemes.value.find(t => t.id === reportThemeId.value) || findReportTheme(reportThemeId.value) || CLASSIC_REPORT_THEME)
const importedTheme = computed(() => customSkins.value.find(k => k.id === reportTheme.value.skinId)?.theme)
const look = useCanvasAppearance('report', reportThemeId, importedTheme)
const stylePanelOpen = ref(false)
const lookTabs = ['内容主题', '画布背景', '背景图', '周几提示']
const lookTab = ref(lookTabs[0])
const lookTone = ref('全部')
watch(lookTab, () => { lookTone.value = '全部' })
function matchesLook(item, tone) {
  if (lookTone.value === '全部') return true
  if (lookTone.value === '已导入') return !!item.skinId
  return lookTone.value === (tone === 'dark' ? '暗色' : '浅色')
}
function backgroundTone(b) { return b.skinId ? b.tone : bgTone(b) }
const visibleThemes = computed(() => allThemes.value.filter(t => matchesLook(t, t.tone)))
const visibleBgs = computed(() => allBgs.value.filter(b => matchesLook(b, backgroundTone(b))))
function setReportBg(id) {
  reportBgId.value = writeReportBg(id, reportGame.value)
}

// ══════════ 画布分区（图片底图 + 分割线）══════════
// 主题管内容样式、背景管整页底纹，分区再补一层：把画布横切成若干区域，
// 每个区域从导入的图片里各自框选一块当底图，区域边界画分割线。
// 图库是全局一份（tr-report-zone-images），分区方案按游戏存（tr-report-zones）。
const zoneImages = ref(readZoneImages())
const zonesState = reactive({ on: false, zones: [] })
const cropZoneId = ref('')
const cropStageRef = ref(null)
/** 画布内容层（.rp-inner）：测宽度 / 高度算画布长宽比，取景等比要用 */
const zoneInnerRef = ref(null)
const canvasRatio = ref(1.5)
let zoneInnerRO = null
const zonePanelOpen = ref(false)
const DIVIDER_OPTIONS = [
  { value: 'none', label: '无' },
  { value: 'left', label: '左' },
  { value: 'right', label: '右' },
  { value: 'top', label: '上' },
  { value: 'bottom', label: '下' },
]

const clampPercent = (v, min, max) => {
  const n = Number(v)
  const safe = Number.isFinite(n) ? n : min
  return Math.round(Math.min(max, Math.max(min, safe)) * 100) / 100
}

function loadZones(gameId) {
  const own = readZones(gameId)
  // 图库是全局的：切游戏时顺手重读一次，别的窗口 / 备份还原改过也能跟上
  zoneImages.value = readZoneImages()
  zonesState.on = own.on
  zonesState.zones = own.zones
  if (!own.zones.some(z => z.id === cropZoneId.value)) {
    cropZoneId.value = own.zones.length ? own.zones[0].id : ''
  }
}
/** 落盘用的是纯对象快照，拖拽 / 拉滑块的高频改动走 200ms 防抖 */
function zoneSnapshot() {
  return {
    on: zonesState.on,
    zones: zonesState.zones.map(z => ({ ...z, crop: { ...z.crop }, divider: { ...z.divider } })),
  }
}
let zoneSaveTimer = null
function saveZones(immediate = false) {
  if (immediate) {
    if (zoneSaveTimer) { clearTimeout(zoneSaveTimer); zoneSaveTimer = null }
    writeZones(reportGame.value, zoneSnapshot())
    return
  }
  if (zoneSaveTimer) clearTimeout(zoneSaveTimer)
  zoneSaveTimer = setTimeout(() => {
    zoneSaveTimer = null
    writeZones(reportGame.value, zoneSnapshot())
  }, 200)
}
function flushZones() {
  if (!zoneSaveTimer) return
  clearTimeout(zoneSaveTimer)
  zoneSaveTimer = null
  writeZones(reportGame.value, zoneSnapshot())
}

const zoneUsageText = computed(() => {
  const kb = Math.round(zoneImagesChars(zoneImages.value) / 1024)
  return `${zoneImages.value.length}/${MAX_ZONE_IMAGES} 张 · ${kb} KB`
})

/** 渲染用：把区域换算成绝对定位 + 底图样式（不改盒模型，导出跟着进图） */
const zoneNodes = computed(() => {
  if (!zonesState.on) return []
  const byId = new Map(zoneImages.value.map(i => [i.id, i]))
  return zonesState.zones.map(z => {
    const img = byId.get(z.imageId) || null
    const side = dividerSide(z)
    // 取景框按「区域比例 ÷ 图片比例」等比修正：区域被拉宽 / 压扁后，
    // 图片仍然只是等比放大裁切，不会被拉变形。
    const crop = normalizeCrop(z.crop, cropAspect(z, img, canvasRatio.value))
    return {
      id: z.id,
      style: zoneBackgroundStyle({ ...z, crop }, img),
      dim: z.dim,
      line: side !== 'none',
      lineSide: side,
      lineStyle: dividerStyle(z, side),
    }
  })
})

function imageNameOf(id) {
  if (!id) return '未选图片'
  const img = zoneImages.value.find(i => i.id === id)
  return img ? img.name : '图片已删除'
}

// 「画布背景图」与原来的「画布背景」互斥：开着背景图时不再套用背景选择，
// 否则两层底纹叠在一起，谁压谁全看运气。
const zonesActive = computed(() => zoneNodes.value.length > 0)
const canvasBgClasses = computed(() => {
  const list = [`rp-theme-${reportTheme.value.id}`, look.className]
  const base = importedTheme.value?.baseTheme
  if (base && REPORT_THEMES.some(t => t.id === base)) list.push('rp-theme-' + base)
  const bg = reportBg.value
  if (!zonesActive.value && bg && bg.skinId) list.push(`rp-bg-skin-${bg.skinId}`)
  return list
})
const canvasBgStyle = computed(() => {
  if (zonesActive.value) return null
  const bg = reportBg.value
  return bg && bg.bg ? { background: bg.bg } : null
})

function selectZone(id) {
  cropZoneId.value = id
}

function toggleZones() {
  if (!zonesState.on && !zonesState.zones.length) {
    const first = zoneImages.value[0]
    const z = makeZone({ imageId: first ? first.id : '' })
    zonesState.zones = [z]
    cropZoneId.value = z.id
  }
  zonesState.on = !zonesState.on
  // 打开就展开设置：开关本身只是个总闸，真正的操作都在下面
  if (zonesState.on) zonePanelOpen.value = true
  saveZones(true)
}

function addZone() {
  if (zonesState.zones.length >= MAX_ZONES) return
  const first = zoneImages.value[0]
  const next = evenZones(zonesState.zones.concat(makeZone({ imageId: first ? first.id : '' })))
  zonesState.zones = next
  zonesState.on = true
  cropZoneId.value = next[next.length - 1].id
  saveZones(true)
}

function removeZone(id) {
  const rest = zonesState.zones.filter(z => z.id !== id)
  zonesState.zones = rest.length ? evenZones(rest) : []
  if (!rest.length) zonesState.on = false
  if (!rest.some(z => z.id === cropZoneId.value)) {
    cropZoneId.value = rest.length ? rest[0].id : ''
  }
  saveZones(true)
}

function setZoneRect(zone, patch) {
  if (!zone) return
  const w = clampPercent(patch.w == null ? zone.w : patch.w, 10, 100)
  const h = clampPercent(patch.h == null ? zone.h : patch.h, 10, 100)
  zone.w = w
  zone.h = h
  zone.x = clampPercent(patch.x == null ? zone.x : patch.x, 0, 100 - w)
  zone.y = clampPercent(patch.y == null ? zone.y : patch.y, 0, 100 - h)
  // 区域比例变了，取景框的等比约束跟着变：顺手写回，免得下次打开才发现
  const img = zoneImages.value.find(i => i.id === zone.imageId) || null
  zone.crop = normalizeCrop(zone.crop, cropAspect(zone, img, canvasRatio.value))
  saveZones()
}

function setZoneDim(zone, value) {
  if (!zone) return
  zone.dim = clampPercent(value, 0, 80)
  saveZones()
}

/** 一键把这栏铺满整幅画布 */
function fillZone(zone) {
  if (!zone) return
  setZoneRect(zone, { x: 0, y: 0, w: 100, h: 100 })
}

function setDivider(zone, patch) {
  if (!zone) return
  zone.divider = { ...zone.divider, ...patch }
  saveZones()
}

/** 导入图片：压缩后进图库，并直接指派给当前区域 */
function pickZoneImages() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.multiple = true
  input.onchange = async () => {
    const files = Array.from(input.files || [])
    if (!files.length) return
    let list = zoneImages.value
    let lastId = ''
    let failReason = ''
    for (const file of files) {
      const img = await fileToZoneImage(file)
      if (!img.dataUrl) {
        failReason = '这张图读不出来：' + (file.name || '未命名')
        continue
      }
      const res = addZoneImage(list, {
        name: (file.name || '图片').replace(/\.[^.]+$/, ''),
        dataUrl: img.dataUrl,
        w: img.w,
        h: img.h,
      }, { persist: false })
      if (!res.ok) { failReason = res.reason; break }
      list = res.list
      lastId = res.id
    }
    // 批量导入只落一次盘：每写一次都要把整个图库序列化，多图时能省掉好几秒卡顿
    zoneImages.value = list === zoneImages.value ? list : writeZoneImages(list)
    if (lastId) assignZoneImage(lastId)
    if (failReason) flashNotice(failReason)
  }
  input.click()
}

function assignZoneImage(id) {
  const img = zoneImages.value.find(i => i.id === id) || null
  if (!zonesState.zones.length) {
    const z = makeZone({ imageId: id })
    z.crop = normalizeCrop({ x: 0, y: 0, w: 100 }, cropAspect(z, img, canvasRatio.value))
    zonesState.zones = [z]
    cropZoneId.value = z.id
  } else {
    const target = cropZone.value || zonesState.zones[0]
    target.imageId = id
    // 换了图就回到「整张图铺满」，否则旧的取景框比例套在新图上会很怪
    target.crop = normalizeCrop({ x: 0, y: 0, w: 100 }, cropAspect(target, img, canvasRatio.value))
    cropZoneId.value = target.id
  }
  zonesState.on = true
  saveZones(true)
}

function deleteZoneImage(id) {
  zoneImages.value = removeZoneImage(zoneImages.value, id)
  for (const z of zonesState.zones) if (z.imageId === id) z.imageId = ''
  // 其它游戏里引用这张图的区域也一并清掉，免得那边停在「图片已删除」
  purgeZoneImageRefs(id)
  saveZones(true)
}

/* ── 取景：图上的百分比矩形（宽高由区域比例锁定，只等比缩放） ── */
const cropZone = computed(() => zonesState.zones.find(z => z.id === cropZoneId.value) || null)
const cropImage = computed(() => {
  const z = cropZone.value
  if (!z || !z.imageId) return null
  return zoneImages.value.find(i => i.id === z.imageId) || null
})
/** 当前区域该有的取景框宽高比 */
const cropAspectNow = computed(() => cropAspect(cropZone.value, cropImage.value, canvasRatio.value))
const cropWidthBounds = computed(() => cropWidthRange(cropAspectNow.value))
/** 显示的取景框：始终是等比修正后的那份 */
const cropShown = computed(() => (cropZone.value ? normalizeCrop(cropZone.value.crop, cropAspectNow.value) : null))
const cropBoxStyle = computed(() => {
  const c = cropShown.value
  if (!c) return null
  return { left: c.x + '%', top: c.y + '%', width: c.w + '%', height: c.h + '%' }
})
const cropPreviewStyle = computed(() => {
  const style = {}
  const c = cropShown.value
  if (cropImage.value && c) {
    const bg = cropToBackground(c)
    style.backgroundImage = `url("${cropImage.value.dataUrl}")`
    style.backgroundSize = bg.backgroundSize
    style.backgroundPosition = bg.backgroundPosition
    style.backgroundRepeat = 'no-repeat'
  }
  return style
})
const cropScaleValue = computed(() => (cropShown.value ? Math.round(cropShown.value.w) : 100))
/** 预览块的宽高比 = 区域在画布上的真实像素比例，这样预览就是最终效果 */
const cropPreviewAspect = computed(() => {
  const z = cropZone.value
  if (!z || !z.h) return 1
  const r = (canvasRatio.value || 1) * (z.w / z.h)
  return Number.isFinite(r) && r > 0 ? r : 1
})
const cropRangeX = computed(() => (cropShown.value ? Math.round(100 - cropShown.value.w) : 0))
const cropRangeY = computed(() => (cropShown.value ? Math.round(100 - cropShown.value.h) : 0))

/** persist=false 用于拖拽过程中：只改内存，松手时一次落盘 */
function setCrop(zone, patch, persist = true) {
  if (!zone) return
  const img = zoneImages.value.find(i => i.id === zone.imageId) || null
  const ratio = cropAspect(zone, img, canvasRatio.value)
  zone.crop = normalizeCrop({ ...zone.crop, ...patch }, ratio)
  if (persist) saveZones()
}
function setCropScale(value) {
  const z = cropZone.value
  if (!z) return
  setCrop(z, { w: clampPercent(value, 1, 100) })
}
function setCropAxis(axis, value) {
  const z = cropZone.value
  if (!z) return
  setCrop(z, { [axis]: value })
}
/** 一键回到整张图 */
function resetCrop() {
  const z = cropZone.value
  if (!z) return
  setCrop(z, { x: 0, y: 0, w: 100 })
}

const cropDrag = { mode: '', startX: 0, startY: 0, origin: null, ratio: 1 }

function stagePoint(e) {
  const el = cropStageRef.value
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (!r.width || !r.height) return null
  return {
    x: clampPercent(((e.clientX - r.left) / r.width) * 100, 0, 100),
    y: clampPercent(((e.clientY - r.top) / r.height) * 100, 0, 100),
  }
}
function beginCropDrag(e, mode) {
  const z = cropZone.value
  const p = stagePoint(e)
  if (!z || !p) return
  e.preventDefault()
  try { cropStageRef.value.setPointerCapture(e.pointerId) } catch { /* 老环境没有指针捕获 */ }
  cropDrag.mode = mode
  cropDrag.startX = p.x
  cropDrag.startY = p.y
  cropDrag.origin = { ...(cropShown.value || z.crop) }
  cropDrag.ratio = cropAspectNow.value
}
function onCropDown(e) {
  const z = cropZone.value
  const p = stagePoint(e)
  if (!z || !p) return
  beginCropDrag(e, 'new')
  setCrop(z, { x: p.x, y: p.y, w: cropWidthBounds.value.min }, false)
}
function onCropBoxDown(e) { beginCropDrag(e, 'move') }
function onCropHandleDown(e) { beginCropDrag(e, 'resize') }
// 拖拽按帧合并：pointermove 一秒能来上百次，每次都重排底图会明显卡顿
let cropMoveRaf = 0
let cropMoveEvent = null
function onCropMove(e) {
  cropMoveEvent = e
  if (cropMoveRaf) return
  cropMoveRaf = requestAnimationFrame(() => {
    cropMoveRaf = 0
    const ev = cropMoveEvent
    cropMoveEvent = null
    if (ev) applyCropMove(ev)
  })
}
function applyCropMove(e) {
  const z = cropZone.value
  if (!z || !cropDrag.mode) return
  const p = stagePoint(e)
  if (!p) return
  const o = cropDrag.origin
  const dx = p.x - cropDrag.startX
  const dy = p.y - cropDrag.startY
  if (cropDrag.mode === 'move') {
    // 平移：宽高不动，位置夹在图片范围内
    setCrop(z, { x: o.x + dx, y: o.y + dy, w: o.w }, false)
  } else if (cropDrag.mode === 'resize') {
    // 只按水平位移改宽，高由比例派生 —— 永远等比
    setCrop(z, { x: o.x, y: o.y, w: o.w + dx }, false)
  } else {
    // 拖出新框：取两个方向里更长的那条，反推宽度，保证框覆盖拖拽范围
    const ratio = cropDrag.ratio > 0 ? cropDrag.ratio : 1
    const w = Math.max(Math.abs(dx), Math.abs(dy) * ratio)
    setCrop(z, {
      x: Math.min(cropDrag.startX, p.x),
      y: Math.min(cropDrag.startY, p.y),
      w,
    }, false)
  }
}
function onCropUp() {
  // 松手前把还没跑的那一帧补上，避免最后几像素被丢掉
  if (cropMoveRaf) { cancelAnimationFrame(cropMoveRaf); cropMoveRaf = 0 }
  if (cropMoveEvent) {
    const ev = cropMoveEvent
    cropMoveEvent = null
    applyCropMove(ev)
  }
  const z = cropZone.value
  if (z && cropDrag.mode === 'new') {
    const c = z.crop
    // 只是点了一下（没拖出框）：恢复成整张图，避免留下一个最小的点
    if (c.w <= cropWidthBounds.value.min + 1) {
      setCrop(z, cropDrag.origin || { x: 0, y: 0, w: 100 }, false)
    }
  }
  cropDrag.mode = ''
  cropDrag.origin = null
  cropMoveEvent = null
  if (z) saveZones(true)
}

// ── 导入皮肤包 ──
// 导出当前外观为皮肤包 JSON。
//   · 当前用的是导入的皮肤 → 原样导出（无损往返）
//   · 当前用的是内置主题   → 从计算样式里读 --rt-* 变量，生成等价 CSS，
//     这样内置外观也能被导出、改、再导入，不用手抄 30 多个变量。
// 变量清单只在 report-skins.js 维护一份（SKIN_CSS_VARS），这里直接引用。
const RT_VAR_NAMES = SKIN_CSS_VARS

/** 一键下载皮肤包示例：交给别的 agent / 自己照着改 */
function downloadSkinExample() {
  const pkg = buildSkinExample()
  downloadBlob(
    new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }),
    pkg.name + '.json',
  )
}

function safeFilePart(text) {
  return String(text || '').replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 40) || '外观'
}

function exportLook() {
  look.withoutOverrides(exportBaseLook)
}
function exportBaseLook() {
  // 当前选中的是不是导入的皮肤？是就原样导出
  const own = customSkins.value.find(k =>
    ('skin-' + k.id) === reportThemeId.value && ('skin-' + k.id) === reportBgId.value)
  if (own && own.theme && own.background) {
    const pkg = {
      type: 'transplant-report-skin', version: 1, name: own.name,
      theme: { ...own.theme, appearance: look.settings }, background: own.background,
    }
    downloadBlob(new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }),
      safeFilePart(own.name) + '-外观.json')
    return
  }

  // 内置外观：从画布的计算样式反推一份等价 CSS
  const wrap = wrapRef.value
  if (!wrap) { flashNotice('找不到画布，无法导出外观'); return }
  const cs = getComputedStyle(wrap)
  const varLines = RT_VAR_NAMES
    .map(name => {
      const v = cs.getPropertyValue(name).trim()
      return v ? '  ' + name + ': ' + v + ';' : ''
    })
    .filter(Boolean)
  const NL = '\n'
  const themeCss = ':scope {' + NL + varLines.join(NL) + NL + '}'

  // 混搭时分别保留导入的主题和背景，包括变量以外的装饰规则。
  const themeSkin = customSkins.value.find(k => k.id === reportTheme.value.skinId)
  const bgSkin = customSkins.value.find(k => k.id === reportBg.value.skinId)
  const bgCss = [
    ':scope {',
    '  background-color: ' + (cs.backgroundColor || '#ffffff') + ';',
    cs.backgroundImage && cs.backgroundImage !== 'none' ? '  background-image: ' + cs.backgroundImage + ';' : '',
    cs.backgroundSize && cs.backgroundSize !== 'auto' ? '  background-size: ' + cs.backgroundSize + ';' : '',
    cs.backgroundPosition ? '  background-position: ' + cs.backgroundPosition + ';' : '',
    cs.backgroundRepeat ? '  background-repeat: ' + cs.backgroundRepeat + ';' : '',
    '}',
  ].filter(Boolean).join(NL)

  const themeLabel = (reportTheme.value && reportTheme.value.label) || '外观'
  const bgLabel = (reportBg.value && reportBg.value.label) || '背景'
  // 导出的包也带上「画布结构 / 变量含义 / 安全边界」，
  // 这样这份 JSON 直接丢给别的 agent 或朋友，对方不用看源码就能接着改。
  const guide = REPORT_SKIN_GUIDE
  const pkg = {
    type: 'transplant-report-skin',
    version: 1,
    name: themeLabel + ' + ' + bgLabel,
    __说明: '从「' + themeLabel + '」导出。theme.css 是基础变量，theme.appearance 保存自定义样式与文案，background.css 是画布背景；改完可以直接再导入。',
    __画布结构: guide.__画布结构,
    __变量: guide.__变量,
    __安全边界: guide.__安全边界,
    __约定: guide.__约定,
    theme: themeSkin?.theme ? { ...themeSkin.theme, appearance: look.settings } : {
      appearance: look.settings,
      baseTheme: reportTheme.value.id,
      label: themeLabel,
      tone: (reportTheme.value && reportTheme.value.tone) || 'light',
      css: themeCss,
    },
    background: bgSkin?.background || {
      label: bgLabel,
      tone: backgroundTone(reportBg.value),
      css: zonesActive.value && reportBg.value.bg ? ':scope { background: ' + reportBg.value.bg + '; }' : bgCss,
    },
  }
  downloadBlob(new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }),
    safeFilePart(themeLabel) + '-外观.json')
}

function importSkin() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.onchange = () => importFile(input.files?.[0])
  input.click()
}

async function importFile(file) {
  if (!file) return
  try {
    const text = await file.text()
    await applyPackage(JSON.parse(text.replace(/^\uFEFF/, '')))
  } catch (error) {
    flashNotice(error instanceof SyntaxError ? '这个文件不是合法 JSON' : '导入失败：' + error.message)
  }
}

async function applyPackage(raw, example = false) {
  const res = parseSkinPackage(raw)
  if (!res.ok) { flashNotice('皮肤包有问题：' + res.error); return }
  const existing = example && customSkins.value.find(k =>
    k.theme?.css === res.skin.theme?.css && k.background?.css === res.skin.background?.css)
  const skin = existing || res.skin
  if (!existing) {
    if (customSkins.value.length >= 40) { flashNotice('已保存 40 套皮肤，请先移除不用的皮肤'); return }
    const saved = writeSkins([...customSkins.value, skin])
    if (!saved) { flashNotice('保存失败，请检查本机存储空间'); return }
    customSkins.value = saved
  }
  if (skin.theme) setReportTheme('skin-' + skin.id)
  if (skin.background) setReportBg('skin-' + skin.id)
  flashNotice('已套用「' + skin.name + '」' + (zonesActive.value ? '，关闭背景图后显示皮肤背景' : ''))
}

function removeSkin(skinId) {
  const k = customSkins.value.find(x => x.id === skinId)
  if (!k) return
  const themeId = 'skin-' + skinId
  const saved = writeSkins(customSkins.value.filter(x => x.id !== skinId))
  if (!saved) { flashNotice('未能保存皮肤列表，删除已取消'); return }
  if (reportThemeId.value === themeId && k.theme) setReportTheme(CLASSIC_REPORT_THEME.id)
  if (reportBgId.value === themeId && k.background) setReportBg(CLASSIC_REPORT_BG.id)
  customSkins.value = saved
  look.forget(themeId)
  flashNotice('已删除皮肤「' + k.name + '」')
}

function setReportTheme(id) {
  reportThemeId.value = writeReportTheme(id, reportGame.value)
}
/* 经典外观：主题与背景各是一张卡片列表，经典简报 + 纯白底从列表里拿出去单放，
   这一颗按钮就是「一键回到最初的样子」。 */
const isClassicLook = computed(() =>
  reportThemeId.value === CLASSIC_REPORT_THEME.id && reportBgId.value === CLASSIC_REPORT_BG.id,
)
function applyClassicLook() {
  setReportTheme(CLASSIC_REPORT_THEME.id)
  setReportBg(CLASSIC_REPORT_BG.id)
}

const sanityLeft = ref('')
const clueExtra = ref('好友位已送完')
const efSanityLeft = ref('')
const efClueExtra = ref('好友位已送完')
const ntePixelLeft = ref('')
const nteStaminaLeft = ref('')
const nteGiftDone = ref(true)

// 画布上的「第 X / Y 天（起—止）」全部**只读跟随所选托管项目**：
// 口径统一由 domain 的 hostView 给（天数含首尾、第几天未开始为 0），
// 这里不再自己按日期算，也不允许在日报上改 —— 要改就改项目本身。
const hostMeta = computed(() => {
  const t = hostTask.value
  if (!t) return { day: '', total: '', start: '', end: '' }
  const hv = hostView(t, { today: todayRef.value })
  return {
    day: hv.started ? hv.dayIndex : '',
    total: hv.totalDays || '',
    start: hv.startDate || '',
    end: hv.endDate || '',
  }
})

// ── 托管项目选择（SelectBox + 脱敏）──
// 托管项目列表直接跟着仓库走（computed，而不是 setup 时的一次性快照）：
// 在「代肝代办」删掉的项目必须立刻从这里消失，否则会留下一条谁都删不掉的幽灵托管。
// todayRef 只负责「跨天」这件事：切回本页时刷新一次，昨天已确认的项目今天会重新出现。
const todayRef = ref(localToday())
const hostingTasks = computed(() => loadHostingTasks(todayRef.value))
const selectedTaskId = ref('')
function loadHostingTasks(today = localToday()) {
  // 只列「当前生效、且能操作」的托管：与「代肝代办」口径一致 ——
  // 已结束（status 0）/ 已归档 / 已取消 / 提前续费(locked) / 今日已确认 的一律不出现，
  // 否则日报下拉里会留下一条在代办页根本看不到、也点不动的记录。
  return projectsRepo.state.value.filter(r => (
    isHosting(r) &&
    r.status !== 0 &&
    !isClosed(r) &&
    !r.locked &&
    r.lastConfirmDate !== today
  ))
}
// 游戏识别一律走「游戏与服务」目录：记录上的 game 既可能是游戏名（老数据），也可能是 id。
// 以前写死三游戏的映射表，导致自建游戏的记录匹配不到、日报页签也永远不会出现。
const reportGames = computed(() => usableGames(gamesRepo.state.value))
// 模板面板标题用：当前页签的游戏名（模板按游戏各存一份）
const currentGameName = computed(() => {
  const g = reportGames.value.find(x => x.id === reportGame.value)
  return g ? g.name : ''
})
function gameKeyOfRecord(t) {
  const all = gamesRepo.state.value
  return gameKeyOf(all, (t && t.game) || '') || usableGames(all)[0]?.id || ''
}
function gameNameOfRecord(t) {
  return gameNameOf(gamesRepo.state.value, (t && t.game) || '')
}
// 页签始终指向一个真实存在的游戏（被停用 / 归档 / 删除后自动切到第一个）
// 页签始终指向一个真实存在的游戏（被停用 / 归档 / 删除后自动切到第一个）
watch(reportGames, (list) => {
  if (!list.length) return
  if (!list.some(g => g.id === reportGame.value)) reportGame.value = list[0].id
}, { immediate: true })

const hostingOptions = computed(() => {
  const rank = (t) => {
    const g = findGame(gamesRepo.state.value, (t && t.game) || '')
    return g ? (Number(g.order) || 0) : 999
  }
  return [...hostingTasks.value]
    .sort((a, b) => rank(a) - rank(b))
    .map(t => {
      const name = getDisplayName(t) || maskAccount(t.account) || '未命名'
      const acct = maskAccount(t.account) || '—'
      const game = gameNameOfRecord(t)
      // 剩余天数 / 今天到期 / 已过期：统一走 domain 的 hostView + hostLeftLabel
      const hv = (t.status === 2 || t.hosting) ? hostView(t, { today: todayRef.value }) : null
      const days = hv ? (hostLeftLabel(hv) || '—') : '—'
      return { value: t.id, label: `${game} | ${name} | ${acct} | ${days}` }
    })
})

// 向父级（ReportPage）上报当前选中项目名，用于页选项卡标签
watch(selectedTaskId, (id) => {
  const t = hostingTasks.value.find(r => String(r.id) === String(id))
  emit('update:label', t ? (getDisplayName(t) || maskAccount(t.account) || '') : '')
})

// 选中的托管被删除（或不再生效）时清空选择：
// 否则工具栏会停在一条已经不存在的项目上，按钮怎么点都没反应。
watch(hostingOptions, (opts) => {
  if (!selectedTaskId.value) return
  if (opts.some(o => String(o.value) === String(selectedTaskId.value))) return
  selectedTaskId.value = ''
  emit('update:label', '')
})

// ── 确认完成（同代肝代办）──
const selectedTask = computed(() => hostingTasks.value.find(t => String(t.id) === String(selectedTaskId.value)) || null)

// 画布上显示的项目：优先当前选中；今天确认过之后项目会从下拉里消失，
// 但画布得继续显示它的真实数据（否则刚确认完就没法导出日报）。
// 记住最后一次选中的 id，用 repo 里的最新数据 —— 别存快照，项目改了要跟着变。
const lastTaskId = ref('')
watch(selectedTask, (t) => { if (t) lastTaskId.value = String(t.id) })
const hostTask = computed(() => {
  const cur = selectedTask.value
  if (cur) return cur
  const id = lastTaskId.value
  if (!id) return null
  const p = projectsRepo.find(id)
  if (!p || !isHosting(p)) return null
  // 切到别的游戏页时不要拿上一个游戏的项目冒充
  if (gameKeyOfRecord(p) !== reportGame.value) return null
  return p
})

// 画布里的托管进度（次数口径，与「代肝代办」一致）
const taskProgress = computed(() => {
  const t = hostTask.value
  if (!t) return null
  const hv = hostView(t, { today: todayRef.value })
  const pct = percentOf(hv && hv.completed, hv && hv.planned)
  if (!hv || !hv.planned) return null
  // 到期提示与列表页同一套口径：剩余天数不含今天
  // 到期 / 做不完的警示：与「代肝代办」同一口径（hostAlert 同时看天数与次数）
  //   两侧加粗 = 过期/今天到期/剩 3 天/做不完；中间加粗 = 剩 2 天；只有细框 = 剩 1 天/≥90%
  const TONE_CLASS = { bars: 'due-1', mid: 'due-3', plain: 'due-2' }
  const alert = hostAlert(hv)
  const due = alert ? alert.full : ''
  const dueLevel = alert ? (TONE_CLASS[alert.tone] || '') : ''
  return {
    pct,
    segments: segmentsByPercent(pct),
    color: progressColorByPercent(pct),
    text: hv.completed + '/' + hv.planned + ' 次 ' + pct + '%',
    due,
    dueLevel,
    title: '已完成 ' + hv.completed + '/' + hv.planned + ' 次（' + pct + '%）' + (alert ? '｜' + alert.full : ''),
  }
})
// 备注：直接在日报里改，写回项目本身（新增记录与日报看到的是同一份）
function setTaskNote(v) {
  const t = selectedTask.value
  if (!t) return
  const note = String(v || '').trim()
  if (note === String(t.note || '')) return
  try { updateProject(t.id, { note }) } catch { /* ignore */ }
}
const selectedConfirmedToday = computed(() => {
  const t = selectedTask.value
  return !!(t && t.status === 2 && t.lastConfirmDate === localToday())
})
const confirmBtnTitle = computed(() => {
  if (!selectedTask.value) return '请先选择托管项目'
  if (selectedConfirmedToday.value) return '该项目今日已确认，明日可再次确认'
  return '确认完成当前页选中的托管项目（同代肝代办）'
})
// ── 确认完成（同代肝代办：多次点击机制见 composables/useConfirmClick + 逐层音效）──
const confirmCfm = useConfirmClick()
const confirmStage = computed(() => (selectedTaskId.value ? confirmCfm.countOf(selectedTaskId.value) : 0))
const confirmBtnText = computed(() => {
  // 文字 = 还差几次（倒计时），全部 4 个字以内
  const left = CONFIRM_TIMES - confirmStage.value
  if (left === 3) return '再点三次'
  if (left === 2) return '再点两次'
  if (left === 1) return '再点一次'
  return '确认完成'
})
function getConfirmStyle() { return confirmCfm.styleOf(selectedTaskId.value || 'unselected') }
function handleConfirm() {
  const id = selectedTaskId.value
  if (!id || !selectedTask.value) return
  if (!confirmCfm.trigger(id)) return
  confirmTaskDone()
}

function confirmTaskDone() {
  if (!selectedTask.value) return
  const r = completeTaskById(selectedTaskId.value)
  if (!r.ok) return
  refreshHosting()
  selectedTaskId.value = ''
  emit('update:label', '')
}

// ── 回填：保存「变更后」，下次填入「变更前」──
function loadRoll() {
  return readJSON(KEYS.REPORT_ROLL, {}) || {}
}
function saveRoll(s) {
  writeJSON(KEYS.REPORT_ROLL, s)
}

function applyTask() {
  if (!selectedTaskId.value) return
  const t = hostingTasks.value.find(r => String(r.id) === String(selectedTaskId.value))
  if (!t) return
  // 自动切换到该项目对应的游戏页（game 可能存 id 也可能存名字，统一成 key 再比）
  const g = gameKeyOfRecord(t)
  if (g && g !== reportGame.value) switchGame(g)
  // 资源：按该项目所属游戏重建资源项，并回填该项目上次记的数值。
  // 同游戏换项目时 reportGame 没变，watch 不会触发，所以这里必须自己再跑一次；
  // nextTick 那次是兜住 switchGame 引起的连锁刷新，避免被后一次覆盖成空。
  hydrateResources()
  nextTick(() => hydrateResources())
}

// ── 任务行（按游戏缓存）──
// 内容来自「数据管理 → 游戏与服务 → 日报预设」（见 domain/report-presets.js）：
// 内置三游戏没配过就回落到各自预设，自建游戏没配就是空卡片。
// 勾选状态与备注按游戏分别保存，切走再切回来不会丢。
// ══════════ 模板草稿（日报页的临时修改）══════════
// 两层状态：
//   · 全局预设 —— 「数据管理 → 游戏与服务 → 日报预设」（game.report），所有时候生效；
//   · 临时草稿 —— 这里的 drafts，落盘到 tr-report-draft，只影响当前这份日报，
//     直到点「恢复默认」清掉，或点「存为全局预设」写回配置。
const drafts = reactive(readReportDrafts())

function presetOf(gameId) {
  return reportPresetFor(gameId, findGame(gamesRepo.state.value, gameId))
}

// 草稿：没有就用全局预设初始化（文案 / 任务项 / 资源项 / 卡片布局四份都来自预设）
function draftFor(gameId) {
  if (!gameId) return { text: {}, daily: [], weekly: [], resources: [], layout: [] }
  if (!drafts[gameId]) {
    const p = presetOf(gameId)
    drafts[gameId] = {
      text: { ...p.text },
      daily: [...p.daily],
      weekly: [...p.weekly],
      resources: [...p.resources],
      layout: normalizeReportLayout(p.layout),
    }
  }
  if (!Array.isArray(drafts[gameId].layout)) drafts[gameId].layout = normalizeReportLayout(null)
  return drafts[gameId]
}

const currentTpl = computed(() => draftFor(reportGame.value))

const tplText = computed(() => currentTpl.value.text || {})

// 渲染用卡片清单：直接取草稿里的对象（同引用），行内 v-model 改动会落到草稿并触发落盘。
// 截图卡没有图片时整张不占位。
const currentCards = computed(() =>
  (currentTpl.value.layout || []).filter(card => {
    if (card.visible === false) return false
    if (card.kind === 'shots' && !images.value.length) return false
    return true
  }),
)

// 草稿落盘（300ms 防抖，避免每敲一个字就写一次）
let draftTimer = null
function flushDraft() {
  if (draftTimer) { clearTimeout(draftTimer); draftTimer = null }
  writeReportDrafts(drafts)
}
function scheduleDraftSave() {
  if (draftTimer) clearTimeout(draftTimer)
  draftTimer = setTimeout(() => { draftTimer = null; writeReportDrafts(drafts) }, 300)
}

// ── 任务行：由草稿的 daily/weekly 生成，勾选状态按游戏缓存 ──
const rowsByGame = reactive({})

// 单次行：内容只在这份日报里有效，不写任何存储（见 report-runtime 的分工）。
// 但 rows 会被反复重建 —— 勾一下别的任务、填一格资源、改一下倒计时都会走到
// syncRows，重建时 value 一开始写死成 ''，于是单次行里刚敲的字就被清空了。
// 这里用组件内的会话表兜住：键是「卡片 + 行名 + 同名序号」，重建时按同一个键
// 回填。不落盘（用普通对象，不参与响应式），页面关掉 / 组件卸载就自然清空。
const oneshotSession = Object.create(null)

function oneshotKeyOf(kind, row, nth) {
  return kind + '|' + (row && row.label ? row.label : '') + '|' + nth
}
function readOneshot(gameId, key) {
  const own = oneshotSession[gameId]
  const v = own ? own[key] : undefined
  return v == null ? '' : String(v)
}
/** 单次行输入：同一份渲染对象与会话表各写一次，重建后才能拿回来 */
function setOneshotValue(row, value) {
  if (!row) return
  row.value = value
  const gameId = reportGame.value
  if (!gameId || !row.oneshotKey) return
  const own = oneshotSession[gameId] || (oneshotSession[gameId] = Object.create(null))
  own[row.oneshotKey] = value
}

function buildRows(items, kind, gameId) {
  // items 可能是旧格式的字符串数组，normalizeRows 统一成 { label, kind, visible }
  // 数据（勾选 / 文本）一律从按托管的运行时表取，模板只管这一行存不存在、叫什么、什么类型
  const nthOf = new Map()
  return normalizeRows(items).map(row => {
    // 同名行可以有多个，序号让每个单次行各有各的键
    const nth = nthOf.get(row.label) || 0
    nthOf.set(row.label, nth + 1)
    const base = { label: row.label, kind: row.kind, visible: row.visible }
    if (row.kind === 'countdown') return base
    // 单次行：每天都是新的，不读也不写运行时存储；只认组件内的会话表
    if (row.kind === 'oneshot') {
      const oneshotKey = oneshotKeyOf(kind, row, nth)
      return { ...base, oneshotKey, value: readOneshot(gameId, oneshotKey) }
    }
    if (row.kind === 'roll') return base
    const st = rowState(kind, row.label) || {}
    if (row.kind === 'text') return { ...base, value: st.value == null ? '' : String(st.value) }
    return { ...base, done: st.done !== false }
  })
}

function syncRows(gameId) {
  if (!gameId) return
  const tpl = draftFor(gameId)
  rowsByGame[gameId] = {
    daily: buildRows(tpl.daily || [], 'daily', gameId),
    weekly: buildRows(tpl.weekly || [], 'weekly', gameId),
  }
}

function rowsFor(gameId) {
  if (!rowsByGame[gameId]) syncRows(gameId)
  return rowsByGame[gameId] || { daily: [], weekly: [] }
}

// ── 倒计时的值：按托管项目分开，不同托管的数据不串 ──
// 勾选 / 文本 / 资源数字：全部按托管项目存，模板只管「有哪些行」
const rtMap = ref(readRuntimeMap())
const rtOf = computed(() => {
  const own = rtMap.value[selectedTaskId.value || '__none']
  return own && typeof own === 'object' ? own : {}
})
/** 某一行的运行时状态 { done, value } */
// 自定义卡片的行：label 可能是空的，所以用「卡片 id # 行序」当键
function customKey(card, i) {
  return '__custom:' + (card && card.id ? card.id : '') + '#' + i
}
function customDone(card, i) {
  const st = rowState('custom', customKey(card, i)) || {}
  return st.done !== false
}
function customValue(card, i) {
  const st = rowState('custom', customKey(card, i)) || {}
  return st.value == null ? '' : String(st.value)
}
function setCustomRow(card, i, patch) {
  setRowState('custom', customKey(card, i), patch)
}

// ── 自定义卡片的另外四种行类型（计时 / 单次 / 顺延）──
// 键统一用 customKey：自定义行的名字可以重复、也可以为空，拿名字当键会串行；
// customKey = 卡片 id + 行序，和完成状态用的是同一个键。
function customCountdown(card, i) {
  const v = countdownToday(cdOf.value[customKey(card, i)], todayRef.value)
  return v == null ? '' : v
}
function setCustomCountdown(card, i, raw) {
  const n = Number(raw)
  const next = raw === '' || !Number.isFinite(n) ? null : n
  cdMap.value = writeCountdown(selectedTaskId.value, customKey(card, i), next, localToday())
}
function customRoll(card, i) {
  const st = resState(customKey(card, i)) || {}
  return {
    before: st.before == null ? '' : String(st.before),
    after: st.after == null ? '' : String(st.after),
  }
}
function setCustomRoll(card, i, field, value) {
  const key = customKey(card, i)
  const today = localToday()
  const st = resState(key) || {}
  const next = {
    before: st.before == null ? '' : String(st.before),
    after: st.after == null ? '' : String(st.after),
  }
  // 跨天了先前移，再写新值（与资源行同一套顺延语义）
  if (st.date && st.date !== today && next.after !== '') {
    next.before = next.after
    next.after = ''
  }
  next[field] = value
  rtMap.value = writeRuntime(selectedTaskId.value, { resources: { [key]: { ...next, date: today } } })
  syncRows(reportGame.value)
}
// 单次行：不落任何存储，只挂在组件内会话表上（前缀 custom 避免和任务行撞键）
function customOneshot(card, i) {
  const own = oneshotSession[reportGame.value]
  const v = own ? own['custom|' + customKey(card, i)] : undefined
  return v == null ? '' : String(v)
}
function setCustomOneshot(card, i, value) {
  const gameId = reportGame.value
  if (!gameId) return
  const own = oneshotSession[gameId] || (oneshotSession[gameId] = Object.create(null))
  own['custom|' + customKey(card, i)] = value
}

function rowState(kind, label) {
  const rows = rtOf.value.rows || {}
  const bucket = rows[kind] || {}
  return bucket[label] || null
}
function setRowState(kind, label, patch) {
  rtMap.value = writeRuntime(selectedTaskId.value, { rows: { [kind]: { [label]: patch } } })
  syncRows(reportGame.value)
}
/** 某个资源的变更前 / 变更后 */
/** 顺延行的两个格子，跟资源行用同一份存储（按行名） */
function rollOf(row) {
  const st = resState(row && row.label) || {}
  return {
    before: st.before == null ? '' : String(st.before),
    after: st.after == null ? '' : String(st.after),
  }
}
/** 写入一格，顺带记「哪天填的」，跨天时 hydrate 会自动前移 */
function setRollValue(row, field, value) {
  if (!row) return
  const today = localToday()
  const st = resState(row.label) || {}
  const next = {
    before: st.before == null ? '' : String(st.before),
    after: st.after == null ? '' : String(st.after),
  }
  // 跨天了先前移，再写新值，免得把昨天的「变更后」写成今天的
  if (st.date && st.date !== today && next.after !== '') {
    next.before = next.after
    next.after = ''
  }
  next[field] = value
  rtMap.value = writeRuntime(selectedTaskId.value, {
    resources: { [row.label]: { ...next, date: today } },
  })
  syncRows(reportGame.value)
}

function resState(label) {
  const res = rtOf.value.resources || {}
  return res[label] || null
}
function setResState(label, patch) {
  rtMap.value = writeRuntime(selectedTaskId.value, {
    resources: { [label]: { ...patch, date: localToday() } },
  })
  syncRows(reportGame.value)
}

const cdMap = ref(readCountdownMap())
const cdOf = computed(() => {
  // 没选托管时用 __none 桶，跟勾选 / 资源一致 —— 填了不能丢
  const own = cdMap.value[selectedTaskId.value || '__none']
  return own && typeof own === 'object' ? own : {}
})
/** 今天的显示值：填过才有数字，没填过是空 */
// 换托管项目时重新读这一份倒计时
watch(selectedTaskId, () => {
  cdMap.value = readCountdownMap()
  rtMap.value = readRuntimeMap()
  syncRows(reportGame.value)
})

function cdValueOf(row) {
  if (!row) return ''
  const v = countdownToday(cdOf.value[row.label], todayRef.value)
  return v == null ? '' : v
}
/** 改数字：把新值和「今天」一起记下，明天再从新值往下减 */
function setCountdown(row, raw) {
  const n = Number(raw)
  const next = raw === '' || !Number.isFinite(n) ? null : n
  cdMap.value = writeCountdown(selectedTaskId.value, row.label, next, localToday())
}

const currentRows = computed(() => rowsFor(reportGame.value))

// 草稿变了（模板面板 / 正文增删）→ 重建行（同名任务的勾选保留）并落盘
watch(drafts, () => {
  syncRows(reportGame.value)
  scheduleDraftSave()
}, { deep: true })

// 全局预设被改过（在「数据管理」里编辑）→ 没有草稿的游戏跟着变
watch(() => gamesRepo.state.value, () => {
  if (!drafts[reportGame.value]) syncRows(reportGame.value)
}, { deep: true })
watch(reportGame, (id) => { if (id && !rowsByGame[id]) syncRows(id) })

// 任务项 / 资源项 / 自定义行的增删都在「模板 → 卡片与布局」里做，
// 画布只负责填写内容，不再提供增删入口（避免同一份结构有两个地方能改）。
function setTplText(key, value) {
  if (!currentTpl.value.text) currentTpl.value.text = {}
  currentTpl.value.text[key] = value
}

// ── 模板面板 ──
const templatePanelOpen = ref(false)


// 「恢复默认」：清掉该游戏的草稿，回到全局预设
function resetTemplate() {
  const id = reportGame.value
  if (!id) return
  clearReportDraft(id)
  delete drafts[id]
  rowsByGame[id] = undefined
  delete rowsByGame[id]
  syncRows(id)
}
/**
 * 模板占位符的取值表。见 domain/report-template.js 的 REPORT_VARIABLES：
 * 文案里写 {day} {left} {game} 这类变量，渲染时换成当前值，
 * 于是同一份模板能随天数变化，不用维护多套。
 */
// 外观按游戏分开存：切游戏时换成那个游戏上次选的那套（各游戏互不影响）。
// immediate 是必需的 —— setup 阶段 reportGame 还是空串，等它被赋值后要立刻套用。
watch(() => reportGame.value, (id) => {
  if (!id) return
  reportThemeId.value = readReportTheme(id)
  reportBgId.value = readReportBg(id)
  loadZones(id)
}, { immediate: true })

const reportVars = computed(() => {
  const task = hostTask.value;
  const hv = task ? hostView(task, { today: todayRef.value }) : null;
  const today = todayRef.value || localToday();
  const dt = new Date(today + 'T00:00:00');
  return {
    sign: currentAuthor.value,
    // 天数 / 剩余 / 日期一律取自 hostView（与列表页、详情页同一口径）
    day: hv ? (hv.started ? hv.dayIndex : 0) : '',
    left: hv && hv.daysLeft != null ? hv.daysLeft : '',
    total: hv ? hv.totalDays : '',
    date: today,
    md: today ? today.slice(5) : '',
    weekday: Number.isFinite(dt.getTime()) ? (WEEKDAY_NAMES[dt.getDay()] || '') : '',
    game: currentGameName.value,
    project: (task && task.name) || '',
    start: hv ? hv.startDate : '',
    end: hv ? hv.endDate : '',
  };
});

function templateText(key, fallback = '') {
  const v = look.label(key, tplText.value[key]);
  return fillReportVars(v == null ? fallback : v, reportVars.value);
}

// ── 标题：走模板文案（每个游戏各一份），{sign} 替换成当前汇报人 ──
// 放在 templateText 之后：immediate watch 会立刻求值，提前定义会读到未初始化的 tplText。
const titleText = computed(() => {
  // templateText 已经做过占位符替换（含 {sign}），这里不用再替换一次
  return templateText('titleTpl', '{sign}的每日汇报')
})
// 模板里改了标题 / 换了游戏 → 同步到 DOM（标题本身仍可直接点着改，手改只在当前会话有效）
watch(titleText, (text) => setTitle(text), { immediate: true })

// 资源名属于模板（在模板面板增删改），数字属于这个托管
// 唯一来源：草稿（没有草稿就用预设）+ 这个托管的运行时数值 + 旧机制 tr-report-roll 兜底。
// 以前这里还有一个 resetResourcesForGame 走「内置预设」，切到自建游戏时预设是空的，
// 它会把这里按草稿读出来的资源项覆盖成空列表 —— 表现为「新游戏资源行不见了，
// 要切一下卡片显隐或做点别的操作才又冒出来」。现在只留这一条链路。
const resources = ref([])
function hydrateResources() {
  const tpl = draftFor(reportGame.value)
  const labels = Array.isArray(tpl.resources) ? tpl.resources.filter(Boolean) : []
  const today = localToday()
  const roll = selectedTaskId.value ? (loadRoll()[selectedTaskId.value] || {}) : {}
  resources.value = labels.map(label => {
    const st = resState(label) || {}
    let before = st.before == null
      ? (roll[label] === undefined || roll[label] === null ? '' : String(roll[label]))
      : String(st.before)
    let after = st.after == null ? '' : String(st.after)
    // ── 顺延（机制，不是按钮）──
    // 上次填「变更后」是在更早的日子 → 它今天就成了「变更前」，变更后清空。
    // 跨天第一次打开日报时自动发生，不需要点任何东西。
    const filledOn = st.date || ''
    if (after !== '' && filledOn && filledOn !== today) {
      before = after
      after = ''
      writeRuntime(selectedTaskId.value, { resources: { [label]: { before, after: '', date: today } } })
    }
    return { label, before, after }
  })
}
watch([selectedTaskId, rtMap, reportGame, drafts], () => hydrateResources(), { immediate: true, deep: true })
// 顺延可能改了存储，读完同步一份到内存态，避免界面和落盘不一致
watch(selectedTaskId, () => { rtMap.value = readRuntimeMap() }, { immediate: true })

// 保存「变更后」→ 下次回填到「变更前」。仅在点击「导出图片 / 复制到剪切板」时触发（不再实时保存）


// ── 今日获取资源 ──
// 资源项现在只有一条来源：hydrateResources（草稿 / 预设 + 运行时数值 + roll 兜底）。
// 切游戏、换项目都走它，避免两条链路互相覆盖。

// ── 资源数值即时记忆（300ms 防抖）──
// 以前只有「导出图片 / 复制到剪贴板」成功后才写 tr-report-roll：
// 用「分享」导出、或者忘了导出，下次选中同一项目就没有数据可回填。
// 现在填完就记，「变更后」优先、没有变更后就记住「变更前」，选中项目即可自动带出。
let rollTimer = null
watch(resources, () => {
  if (!selectedTaskId.value) return
  if (rollTimer) clearTimeout(rollTimer)
  rollTimer = setTimeout(() => {
    rollTimer = null
    const id = selectedTaskId.value
    if (!id) return
    const roll = loadRoll()
    const entry = roll[id] || {}
    resources.value.forEach(r => {
      const v = (r.after !== '' && r.after != null) ? r.after : r.before
      if (r.label && v !== '' && v != null) entry[r.label] = v
    })
    roll[id] = entry
    saveRoll(roll)
  }, 300)
}, { deep: true })


function switchGame(gameId) {
  // 标题与汇报人由 watch(currentAuthor) 自动跟进
  reportGame.value = gameId
}
// 「线索传递」两个游戏各存一份状态，模板里用同一个可写 computed 绑定
const clueValue = computed({
  get: () => (reportGame.value === 'ak' ? clueExtra.value : efClueExtra.value),
  set: (v) => {
    if (reportGame.value === 'ak') clueExtra.value = v
    else efClueExtra.value = v
  },
})
function setTitle(text) {
  if (titleRef.value) titleRef.value.textContent = text
}
function resetPlan() {
  if (planRef.value) planRef.value.innerHTML = '<div></div>'
}
function onPlanEnter(e) {
  e.preventDefault()
  document.execCommand('insertLineBreak')
}

function resetAll() {
  // 托管日期 / 天数不再由日报维护（只读跟随项目），这里只清「当天可填写」的内容
  sanityLeft.value = ''
  clueExtra.value = '好友位已送完'
  efSanityLeft.value = ''
  efClueExtra.value = '好友位已送完'
  ntePixelLeft.value = ''
  nteStaminaLeft.value = ''
  nteGiftDone.value = true
  resetTemplate()
  currentRows.value.daily.forEach(t => { if (t.kind === 'check') setRowState('daily', t.label, { done: true }) })
  currentRows.value.weekly.forEach(t => { if (t.kind === 'check') setRowState('weekly', t.label, { done: true }) })
  resources.value = []
  // 资源名仍按模板走（草稿 / 预设），数值清空
  const tpl = draftFor(reportGame.value)
  ;(Array.isArray(tpl.resources) ? tpl.resources.filter(Boolean) : []).forEach(label => {
    resources.value.push({ label, before: '', after: '' })
  })
  resetPlan()
  if (noteRef.value) noteRef.value.innerHTML = '<div></div>'
  images.value.forEach(u => URL.revokeObjectURL(u))
  images.value = []
}

function onPaste(e) {
  const items = e.clipboardData?.items
  if (!items) return
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const blob = item.getAsFile()
      if (blob) { images.value.push(URL.createObjectURL(blob)); e.preventDefault() }
    }
  }
}
function onImgFiles(e) {
  const files = e.target.files
  if (!files) return
  for (const file of files) images.value.push(URL.createObjectURL(file))
  e.target.value = ''
}

// 「日常」是否全部为「未完成/无」（用于导出时隐藏周常与托管信息）
const dailyAllUndone = computed(() => {
  const rows = currentRows.value.daily
  if (rows.some(t => t.done)) return false
  // AK / EF 的「线索传递」也算日常的一部分；NTE 没有这一行
  if (reportGame.value === 'ak') return !clueExtra.value
  if (reportGame.value === 'endfield') return !efClueExtra.value
  return true
})


// 托管项目列表是 computed，删掉项目后这里会自动更新；refreshHosting 只刷新「今天」，
// 让跨天后昨天已确认的项目重新回到列表里（ReportPage 切回本页时会调用）。
// 设置里改了「每日刷新时间」也走同一条路：换成新的游戏日重新算一遍。
function refreshHosting() {
  todayRef.value = localToday()
  // 跨天 / 回到本页时补一次漏做（与代肝代办同一口径）
  try { reconcileMissedDays({ today: todayRef.value }) } catch { /* 校正失败不影响浏览 */ }
}
onMounted(() => window.addEventListener('tr-daily-reset-changed', refreshHosting))

// 导出流程（空字段填充 / 控件替换 / html2canvas / 下载与剪贴板）统一在
// composables/useReportExport.js；组件只提供画布引用、资源行与「日常是否全未完成」。
const { exportImage, shareImage, busy, lastError } = useReportExport({
  wrapRef, noteRef, planRef,
  resources,
  dailyAllUndone,
  backgroundBase: () => (zonesActive.value ? '#ffffff' : reportBg.value.base),
  onExported: () => {}, // 顺延改成手动按钮，导出不再自动改数据
})

// 按钮下方的红字提示：替代所有 alert / confirm，5 秒后自动消失
const notice = ref('')
let noticeTimer = 0
function flashNotice(text) {
  notice.value = String(text || '')
  if (noticeTimer) clearTimeout(noticeTimer)
  if (!notice.value) return
  noticeTimer = setTimeout(() => { notice.value = ''; noticeTimer = 0 }, 5000)
}
onUnmounted(() => window.removeEventListener('tr-daily-reset-changed', refreshHosting))
defineExpose({ refreshHosting })
</script>

<style scoped>
/* 工具栏里的托管进度：次数 + 10 格刻度，贴按钮右侧 */
.rp-progress { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; }
.rp-progress-text { font-family: var(--font-mono); font-size: 11px; }

.rp-progress-bar { display: flex; gap: 1px; width: 82px; }
.rp-progress-seg {
  flex: 1 1 0; height: 7px;
  border: 1px solid var(--border-color); opacity: 0.3;
}
.rp-progress-seg.on { opacity: 1; }
/* 临期：细边框 + 顶部一条分段加粗，三档用「颜色 + 长度」区分（与代肝代办一致）
   可做 3 天 → 琥珀 + 中间一小段；可做 2 天 → 橙 + 中间大半段；可做 1 天 / 过期 → 红 + 两侧整段 */
.rp-progress.is-due {
  position: relative;
  border: 1px solid var(--due-color, #d9534f);
  padding: 2px 6px;
}
.rp-progress.is-due::before {
  content: '';
  position: absolute;
  top: -1px; height: 4px;
  display: none;
  background: var(--due-color, #d9534f);
}
.rp-progress.due-2 { --due-color: #c99a2e; }
.rp-progress.due-3 { --due-color: #e07a2e; }
.rp-progress.due-1 { --due-color: #d9534f; }
.rp-progress.due-2::before { display: block; left: 42%; right: 42%; }
.rp-progress.due-3::before { display: block; left: 25%; right: 25%; }
.rp-progress.due-1::before {
  display: block; left: 0; right: 0;
  background: linear-gradient(90deg, var(--due-color) 0 40%, transparent 40% 60%, var(--due-color) 60% 100%);
}
/* 默认单行。选中项目后另起一行容纳可编辑备注。 */
.rp-toolbar { flex-wrap: wrap; gap: 8px 14px; }
.rp-toolbar-buttons { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
.rp-toolbar-meta { display: flex; align-items: center; gap: 12px; margin-left: auto; }
.rp-toolbar.has-task .rp-toolbar-buttons, .rp-toolbar.has-task .rp-toolbar-meta,
.rp-toolbar .rp-notice-row { flex-basis: 100%; min-width: 0; }
.rp-toolbar .rp-notice-row { order: 1; }
.rp-toolbar-right {
  margin-left: auto; display: flex; align-items: center; gap: 8px;
}

/* 7 天：与画布里的单选框同一套样式（2px 外框 + 中间实心方块），不写字 */
.rp-note-inp {
  flex: 1; min-width: 120px; max-width: 640px; height: 30px; padding: 0 8px;
  border: 2px solid var(--border-color); background: var(--bg-secondary);
  color: var(--text-primary); font-family: var(--font-mono); font-size: 12px;
}
.rp-note-inp::placeholder { color: var(--text-primary); opacity: 0.35; }
.rp-note-inp:focus { outline: none; border-color: var(--accent); }
/* 一排方框 + 左侧提示，不加底板 */
.rp-week-row { display: flex; align-items: center; gap: 4px; }
/* 方框：深色外框 + 主题色实心块 —— 框与块不同色才有层次，浅色主题下也清楚 */
/* 当天提示：和备注同一套大边框，宽度同样按内容自适应 */
.rp-week-tip-inp {
  flex: 0 0 auto; width: auto; min-width: 116px; max-width: 220px; height: 30px; padding: 0 8px;
  margin-right: 6px;
  field-sizing: content;
  border: 2px solid var(--border-color); background: var(--bg-secondary);
  color: var(--text-primary); font-family: var(--font-mono); font-size: 11px; text-align: right;
}
.rp-week-tip-inp::placeholder { color: var(--text-primary); opacity: 0.35; }
.rp-week-tip-inp:focus { outline: none; border-color: var(--accent); }
.rp-week-box {
  position: relative; box-sizing: border-box;
  width: 17px; height: 17px;
  border: 2px solid var(--wk, var(--text-primary));
  background: var(--bg-primary);
}
/* 中间的实心方块：单选框被选中时的样子 */
.rp-week-box::after {
  content: ''; position: absolute; left: 50%; top: 50%;
  width: 9px; height: 9px; transform: translate(-50%, -50%);
  background: var(--wk, var(--accent));
}
/* 当天：主题反色 —— 用正文色填充、内块换成底色，与其余格反差最大 */
.rp-week-box.now {
  background: var(--text-primary);
  border-color: var(--text-primary);
}
.rp-week-box.now::after { background: var(--bg-primary); }

/* ── 外观面板：周几提示配置 ── */
.rp-week-grid {
  grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2, 1fr);
  gap: 6px 12px; margin-bottom: 8px;
}
.rp-week-item { display: flex; align-items: center; gap: 6px; padding: 2px 6px; }
.rp-week-item.active { background: var(--bg-secondary); outline: 1px solid var(--accent); }
.rp-week-name { flex: 0 0 34px; font-family: var(--font-mono); font-size: 11px; font-weight: 700; }
.rp-week-tip {
  flex: 1; min-width: 0; height: 24px; padding: 0 8px;
  border: 1px solid var(--border-color); background: var(--bg-secondary);
  color: var(--text-primary); font-family: var(--font-mono); font-size: 11px;
}
.rp-week-tip:focus { outline: none; border-color: var(--accent); }
/* 导出/复制的失败提示（进行中由按钮文字体现） */
.rp-export-err {
  font-family: var(--font-mono); font-size: 11px; color: #d00;
  align-self: center; margin-left: 6px;
}
.rp-sheet { display: flex; flex-direction: column; width: 100%; height: 100%; overflow: hidden; background: var(--bg-primary); color: var(--text-primary); }
.rp-sheet .rp-body { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; }
.rp-sheet .rp-body::-webkit-scrollbar { display: none; }
.rp-task-row { position: relative; }
.rp-hint { font-size: 11px; opacity: 0.4; font-family: var(--font-mono); }

/* ── 汇报外观：工具栏按钮 + 侧边弹窗（版式与项目详情窗口一致） ── */
.rp-look-btn { display: inline-flex; flex-shrink: 0; }
/* 弹窗：高度随内容，内容超出时可滑动，但不显示滚动条 —— 点遮罩即可关闭 */
.look-tabs, .look-filter { display: flex; gap: 6px; }
.look-tabs { padding: 12px 16px 0; border-bottom: 1px solid var(--border-color); }
.look-tabs button {
  flex: 1; border: 0; background: none; color: inherit; padding: 10px 0;
  font-size: 13px; cursor: pointer; border-bottom: 3px solid transparent;
}
.look-tabs button[aria-pressed=true] { border-color: var(--text-primary); font-weight: 800; }
.look-tabs button:hover { background: var(--bg-secondary); }
.look-filter { margin-bottom: 10px; }
.look-notice { margin: 8px 16px; font-size: 12px; }
.look-scroll .rp-look-tip { opacity: .8; font-size: 12px; margin: 4px 0 16px; }
.look-scroll .rp-opt-name { font-size: 12px; }
.look-scroll .rp-opt-row { width: 100%; padding: 4px 2px; }
.look-scroll .rp-opt-tone.tone-dark { color: var(--bg-primary); background: var(--text-primary); border-color: var(--text-primary); }
.look-scroll .rp-theme-thumb, .look-scroll .rp-bg-thumb { height: 60px; }
.look-scroll .rp-skin-del { opacity: 0; width: 22px; height: 22px; }
.rp-skin-cell:hover .rp-skin-del, .rp-skin-cell:focus-within .rp-skin-del { opacity: 1; }
.look-scroll .rp-theme-card.active, .look-scroll .rp-bg-card.active { border-color: var(--text-primary); }
.look-scroll .active .rp-opt-name::before { content: '✓ '; }
.look-scroll .rp-week-grid { grid-template-columns: 1fr; }
.look-scroll .rp-week-tip { height: 32px; font-size: 13px; }
.look-actions .rp-classic-btn, .look-scroll .rp-classic-btn { font-size: 12px; padding: 6px 10px; letter-spacing: 0; }
.rp-look-wrap { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 0; }
/* 主题与背景都是一条平铺带（不再按风格系列分组）：卡片直接四列换行。 */
.rp-look-row { display: flex; gap: 12px; flex-wrap: wrap; }
/* 汇报外观下面 · 右侧「经典外观」：经典简报 + 纯白底，一个按钮同时定下两件事 */
.rp-look-foot { display: flex; justify-content: flex-end; padding-top: 6px; }
.rp-classic-btn {
  padding: 4px 12px; min-height: 26px;
  border: 1px solid var(--border-color);
  background: none; color: var(--text-primary);
  font-family: var(--font-mono); font-size: 10px; letter-spacing: 1.2px;
  cursor: pointer;
  transition: background-color var(--motion-duration-fast, 120ms) ease, color var(--motion-duration-fast, 120ms) ease;
}
.rp-classic-btn:hover { background: var(--text-primary); color: var(--bg-primary); }
.rp-classic-btn.active {
  background: var(--state-bg, var(--accent)); color: var(--state-fg, var(--accent-ink));
  border-color: var(--state-border, var(--accent));
}
/* 四列宽度挂在 .rp-skin-cell 上：卡片外面套了一层（为了放删除按钮），
   原来的直接子选择器 `.rp-look-row > .rp-theme-card` 不再命中，
   宽度必须由包裹层承担，卡片自己撑满 cell。 */
.rp-look-row > .rp-skin-cell { flex: 0 0 calc((100% - 36px) / 4); min-width: 0; }
.rp-look-row > .rp-skin-cell > .rp-theme-card,
.rp-look-row > .rp-skin-cell > .rp-bg-card { width: 100%; }
/* 弹窗里的分区标题收紧一点，保证整屏可见 */
.rp-look .detail-section { padding: 8px 0 3px; }

/* ── 画布分区面板：图库 + 区域列表 + 取景 ── */
.rp-zone-panel { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 6px; margin-bottom: 4px; }
.rp-zone-bar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.rp-zone-bar .rp-classic-btn[disabled] { opacity: 0.4; cursor: not-allowed; }
.rp-zone-usage, .rp-zone-empty { margin: 0; font-size: 12px; opacity: .8; line-height: 1.6; }
/* 图库：点缩略图 = 指派给当前区域 */
.rp-zone-lib { display: flex; gap: 6px; flex-wrap: wrap; }
.rp-zone-lib-item { position: relative; width: 76px; display: flex; flex-direction: column; gap: 2px; }
.rp-zone-lib-img { width: 76px; height: 46px; object-fit: cover; display: block; border: 1px solid var(--border-color); cursor: pointer; }.rp-zone-lib-item.active .rp-zone-lib-img { outline: 2px solid var(--accent); outline-offset: -2px; }
.rp-zone-lib-name { font-family: var(--font-mono); font-size: 9px; opacity: 0.6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* 区域列表 */
.rp-zone-list { display: flex; flex-direction: column; gap: 4px; }
.rp-zone-item { display: flex; flex-direction: column; gap: 3px; padding: 4px 6px; border: 1px solid var(--border-color); cursor: pointer; }
.rp-zone-item.active { border-color: var(--accent); box-shadow: inset 3px 0 0 var(--accent); }
.rp-zone-item-top { display: flex; align-items: center; gap: 6px; }
.rp-zone-cap { flex: 0 0 auto; font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.6px; opacity: 0.75; }
.rp-zone-geo { flex: 0 0 auto; font-family: var(--font-mono); font-size: 9px; opacity: 0.45; }
.rp-zone-src { flex: 1; min-width: 0; font-size: 10px; opacity: 0.55; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rp-zone-detail { display: flex; flex-direction: column; gap: 3px; padding-top: 2px; border-top: 1px dashed var(--border-color); margin-top: 2px; }
.rp-zone-sliders,
.rp-zone-divrow { display: flex; align-items: center; gap: 3px 8px; flex-wrap: wrap; }
.rp-zone-sliders label { display: flex; align-items: center; gap: 3px; font-family: var(--font-mono); font-size: 10px; opacity: 0.8; }
.rp-zone-sliders label b { min-width: 20px; font-weight: 700; text-align: right; opacity: 0.6; }
.rp-zone-sliders input[type="range"] { width: 74px; height: 12px; accent-color: var(--accent); }
.rp-zone-divrow input[type="range"] { width: 52px; height: 12px; accent-color: var(--accent); }
.rp-zone-mini { padding: 1px 6px; border: 1px solid var(--border-color); background: none; color: var(--text-primary); font-family: var(--font-mono); font-size: 10px; cursor: pointer; }
.rp-zone-mini.on { background: var(--accent); border-color: var(--accent); color: var(--accent-ink, #fff); }
.rp-zone-color { width: 22px; height: 18px; padding: 0; border: 1px solid var(--border-color); background: none; cursor: pointer; }
.rp-zone-del { flex: 0 0 auto; width: 16px; height: 16px; padding: 0; border: 1px solid var(--border-color); background: none; color: var(--text-primary); font-size: 12px; line-height: 1; cursor: pointer; }
.rp-zone-lib-item .rp-zone-del { position: absolute; top: 0; right: 0; }
.rp-zone-del:hover { background: #d00; border-color: #d00; color: #fff; }
/* 取景：左边是原图上的框，右边是「铺满区域后的效果」 + 微调滑块 */
.rp-crop { display: flex; gap: 10px; align-items: flex-start; }
.rp-crop-stage { position: relative; flex: 1 1 auto; max-width: 60%; min-width: 0; overflow: hidden; border: 1px solid var(--border-color); line-height: 0; touch-action: none; cursor: crosshair; user-select: none; }
.rp-crop-img { display: block; width: 100%; height: auto; pointer-events: none; }
.rp-crop-none { display: flex; align-items: center; justify-content: center; height: 90px; padding: 0 10px; text-align: center; font-family: var(--font-mono); font-size: 10px; line-height: 1.5; opacity: 0.5; }
.rp-crop-box { position: absolute; border: 1px solid var(--accent); box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.34); cursor: move; }
.rp-crop-handle { position: absolute; right: -7px; bottom: -7px; width: 16px; height: 16px; background: var(--accent); border: 2px solid #fff; cursor: nwse-resize; }
.rp-crop-side { flex: 0 0 38%; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.rp-crop-preview { width: 100%; height: auto; max-height: 96px; border: 1px solid var(--border-color); background-color: var(--bg-secondary); }
.rp-crop-row { display: flex; align-items: center; gap: 4px; font-family: var(--font-mono); font-size: 10px; opacity: 0.8; }
.rp-crop-row input[type="range"] { flex: 1; min-width: 0; height: 12px; accent-color: var(--accent); }
/* ── 主题卡：缩略图由主题变量渲染，能看出标题带 / 信息栏 / 卡片头的实际外观 ── */
.rp-theme-card {
  display: flex; flex-direction: column; gap: 2px;
  padding: 3px;
  border: 2px solid transparent; background: none; cursor: pointer;
  transition: border-color var(--motion-duration-fast, 120ms) ease;
  text-align: left;
}
.rp-theme-card:hover { border-color: var(--border-color); }
.rp-theme-card.active { border-color: var(--accent); }
.rp-theme-thumb {
  display: flex; flex-direction: column; gap: 2px;
  width: 100%; height: 42px; padding: 3px;
  border: 1px solid var(--border-color);
  /* 缩略图的底色跟随主题的明暗倾向（暗色主题是深底，一眼就能分辨） */
  background: var(--rt-canvas, #ffffff);
  overflow: hidden;
}
.rp-theme-card.active .rp-theme-thumb { box-shadow: 0 0 0 1px var(--accent); }
.rtt-title { height: 10px; background: var(--rt-title-bg); box-shadow: inset 0 -1px 0 var(--rt-head-rule); }
.rtt-meta  { height: 7px; background: var(--rt-meta-bg); border: 1px solid var(--rt-meta-edge); box-shadow: inset 2px 0 0 var(--rt-meta-bar); }
.rtt-card  { flex: 1; min-height: 0; display: flex; flex-direction: column; border: 1px solid var(--rt-card-edge); background: var(--rt-card-bg); }
.rtt-head  { height: 8px; background: var(--rt-head-bg); box-shadow: inset 0 -1px 0 var(--rt-head-rule); }
.rtt-body  { flex: 1; background: var(--rt-inp-bg); }
/* ── 背景卡：缩略图直接用与画布相同的 background 值 ── */
.rp-bg-card {
  display: flex; flex-direction: column; gap: 2px;
  padding: 3px;
  border: 2px solid transparent; background: none; cursor: pointer;
  transition: border-color var(--motion-duration-fast, 120ms) ease;
}
.rp-bg-card:hover { border-color: var(--border-color); }
.rp-bg-card.active { border-color: var(--accent); }
.rp-bg-thumb {
  display: block; width: 100%; height: 34px;
  border: 1px solid var(--border-color);
}
.rp-bg-card.active .rp-bg-thumb { box-shadow: 0 0 0 1px var(--accent); }
.rp-opt-name {
  font-size: 10px; font-family: var(--font-mono); text-align: left;
  color: var(--text-primary); opacity: 0.85; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis;
}
/* 名称 + 明暗标签同一行 */
.rp-opt-row { display: flex; align-items: center; gap: 4px; min-width: 0; }
.rp-opt-row .rp-opt-name { flex: 1; min-width: 0; }
/* 明暗标签：浅 = 中性描边，暗 = 强调色描边（暗色主题要配深色背景，需要被看见） */
.rp-opt-tone {
  flex-shrink: 0;
  font-size: 9px;
  font-family: var(--font-mono);
  line-height: 1.5;
  padding: 0 3px;
  border: 1px solid currentColor;
  color: var(--text-primary);
  opacity: 0.45;
}
.rp-opt-tone.tone-dark {
  color: var(--accent);
  border-color: var(--accent);
  opacity: 0.95;
}
/* 分区下面的一句说明 */
.rp-look-tip {
  grid-column: 1 / -1;
  margin: 0 0 2px;
  font-size: 10px;
  font-family: var(--font-mono);
  line-height: 1.5;
  opacity: 0.5;
}
.rp-theme-card.active .rp-opt-name { opacity: 1; font-weight: 700; }
.rp-bg-card.active .rp-opt-name { opacity: 1; font-weight: 700; }
/* 控件右侧的项目备注 */
.rp-note {
  max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 11px; font-family: var(--font-mono); opacity: 0.75;
  padding: 2px 8px; border: 1px solid var(--border-color); flex-shrink: 1;
}
.rp-body { padding: 12px 0; }
/* ── 主题变量：默认值 = 经典简报 ──
   同时挂在画布（.rp-wrap）和主题缩略图（.rp-theme-thumb）上，
   这样缩略图能直接用同一套变量渲染，做到「所见即所得」。
   各 .rp-theme-<id> 只覆盖这些变量，再按需要加不占布局的装饰。 */
.rp-wrap,
.rp-theme-thumb {
  /* 画布底色倾向：浅色主题白底、暗色主题深底（只给缩略图当底，不影响导出） */
  --rt-canvas: #ffffff;
  --rt-ink: #0d0d0d;
  --rt-ink-dim: rgba(13, 13, 13, 0.42);
  --rt-title-fg: #0d0d0d;
  --rt-title-bg: transparent;
  --rt-tab-edge: rgba(0, 0, 0, 0.15);
  --rt-tab-fg: #0d0d0d;
  --rt-tab-on-bg: #0d0d0d;
  --rt-tab-on-fg: #ffffff;
  --rt-card-bg: transparent;
  --rt-card-edge: rgba(0, 0, 0, 0.1);
  --rt-head-bg: #f5f5f5;
  --rt-head-fg: #0d0d0d;
  --rt-head-rule: rgba(0, 0, 0, 0.06);
  --rt-meta-bg: #fafafa;
  --rt-meta-fg: #0d0d0d;
  --rt-meta-edge: rgba(0, 0, 0, 0.1);
  --rt-meta-bar: transparent;
  --rt-inp-bg: #ffffff;
  --rt-inp-fg: #0d0d0d;
  --rt-inp-edge: rgba(0, 0, 0, 0.12);
  --rt-radio: #0d0d0d;
  --rt-radio-checked: #0d0d0d;
  --rt-accent: #0d0d0d;
  --rt-row-rule: transparent;
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(0, 0, 0, 0.1);
  --rt-btn-edge: rgba(0, 0, 0, 0.15);
  --rt-btn-on-bg: #0d0d0d;
  --rt-btn-on-fg: #ffffff;
}
/* 画布：布局完全固定（宽度 / 内边距 / 结构都不随主题变化） */
.rp-wrap {
  /* position 让「绝对定位的装饰」以画布为基准：主题的装订脊 / 档头、
     以及导入皮肤的 ::before 背景层都按画布四边定位，而不是跑到窗口边缘去 */
  position: relative;
  max-width: 920px; margin: 0 auto; padding: 24px; background: #fff;
  color: var(--rt-ink);
}
/* ── 画布分区：图片底图 + 分割线 ──
   分区层要铺满画布，就得有个定位基准。这里用内层 .rp-inner 承担，而不是给
   .rp-wrap 加 position —— 各主题的装订脊 / 档头都是「相对画布」的绝对定位
   伪元素，动 .rp-wrap 会把它们挪位。
   负 margin + 等值 padding：让 .rp-inner 的盒子正好等于整幅画布（含 .rp-wrap
   的 24px 内边距），分区图才能顶到四条边，不会在四周留一圈白框。
   z-index: 0（不用负值）+ 内容抬到 1：html2canvas 兜底路径对负 z-index 不稳定，
   这样两种导出引擎都能把底图拍进去。 */
.rp-inner {
  position: relative; isolation: isolate;
  /* 内容层高于任何背景层（画布分区图、导入皮肤的 ::before 等） */
  z-index: 3;
  margin: -24px; padding: 24px;
}
.rp-zones { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }
/* 正文只在这一层抬到分区层之上。不要改成逐个直接子元素加 z-index：
   那会让 .rp-meta 也变成层叠上下文，日报里 SelectBox 的下拉面板
   （position: fixed + z-index: 100000）就会被困在里面、被下方卡片盖住。 */
.rp-inner > .rp-content { position: relative; z-index: 1; }
.rp-zone { position: absolute; }
.rp-zone-dim { position: absolute; inset: 0; background: #000; }
.rp-zone-line { position: absolute; }
.rp-zone-line.is-left { left: 0; top: 0; bottom: 0; }
.rp-zone-line.is-right { right: 0; top: 0; bottom: 0; }
.rp-zone-line.is-top { left: 0; right: 0; top: 0; }
.rp-zone-line.is-bottom { left: 0; right: 0; bottom: 0; }
.rp-title { font-size: 18px; font-weight: 800; letter-spacing: 2px; margin-bottom: 14px; outline: none; color: var(--rt-title-fg); }
/* 标题行 / 游戏页签永远压在内容层最上面：皮肤的装饰层再怎么写也盖不到它们 */
.rp-title-row { display: flex; align-items: center; margin-bottom: 14px; position: relative; z-index: 2; background: var(--rt-title-bg); }
.rp-title-row .rp-title { margin-bottom: 0; flex: 1; }
.rp-game-tabs { display: flex; gap: 0; margin-left: 48px; position: relative; z-index: 2; }
.rp-game-tabs button { font-size: 12px; padding: 4px 14px; border: 1px solid var(--rt-tab-edge); background: none; cursor: pointer; font-family: inherit; margin-left: -1px; color: var(--rt-tab-fg); }
.rp-game-tabs button:first-child { margin-left: 0; }
.rp-game-tabs button.active { background: var(--rt-tab-on-bg); color: var(--rt-tab-on-fg); border-color: var(--rt-tab-on-bg); }
.rp-author-box { display: flex; align-items: center; gap: 0; margin-left: 16px; }
.rp-author-label { font-size: 10px; color: var(--rt-ink-dim); font-family: var(--font-mono); margin-right: 6px; }
.rp-author-name { font-size: 12px; padding: 4px 14px; border: 1px solid var(--rt-tab-edge); font-family: inherit; color: var(--rt-tab-fg); }
.rp-card { border: 1px solid var(--rt-card-edge); background: var(--rt-card-bg); margin-bottom: 10px; }
.rp-cards-row { display: flex; gap: 10px; margin-bottom: 10px; }
.rp-cards-row .rp-card { margin-bottom: 0; }
.rp-half { flex: 1; min-width: 0; }
/* ── 卡片流（顺序 / 宽度由「模板 → 卡片与布局」决定）──
   整行卡独占一行；连续两张半宽卡由 flex-wrap 自动并排，不必写坐标 */
.rp-card-flow { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 10px; }
.rp-card-flow > .rp-card { margin-bottom: 0; }
.rp-card-flow > .rp-half { flex: 1 1 calc(50% - 5px); min-width: 0; }
.rp-card-flow > .rp-full { flex: 1 1 100%; min-width: 0; }
/* 自定义卡片的条目输入：平时看不出边框，像正文一行；悬停/聚焦才露出输入框 */
.rp-free-inp {
  flex: 1; min-width: 0;
  border-color: transparent;
  background: transparent;
}
.rp-free-inp:hover { border-color: var(--rt-inp-edge); }
.rp-free-inp:focus { border-color: var(--rt-accent); }
.rp-card-head { padding: 8px 14px; background: var(--rt-head-bg); color: var(--rt-head-fg); border-bottom: 1px solid var(--rt-head-rule); font-size: 13px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
.rp-reset-sm { font-size: 10px; padding: 1px 8px; border: 1px solid var(--rt-btn-edge); background: none; cursor: pointer; font-family: var(--font-mono); font-weight: 400; margin-left: auto; color: var(--rt-head-fg); }
.rp-reset-sm:hover { background: var(--rt-btn-on-bg); color: var(--rt-btn-on-fg); }
.rp-card-body { padding: 0; }
.rp-meta { font-size: 13px; padding: 10px 14px; border: 1px solid var(--rt-meta-edge); margin-bottom: 12px; background: var(--rt-meta-bg); color: var(--rt-meta-fg); display: flex; align-items: center; gap: 4px; flex-wrap: wrap; box-shadow: inset 5px 0 0 var(--rt-meta-bar); }
.rp-inp { border: 1px solid var(--rt-inp-edge); padding: 3px 6px; font-size: 12px; font-family: inherit; background: var(--rt-inp-bg); line-height: 1.2; vertical-align: baseline; color: var(--rt-inp-fg); }
.rp-inp:focus { border-color: var(--rt-accent); outline: none; }
.rp-date-sm { width: 115px; }
.rp-num { width: 52px; text-align: center; }
/* 资源行：与「每日任务」同构 —— 资源名 / 变更前 / 变更后 三列等分。
   原来「→」单独占一格，半宽卡里把三个输入框挤得几乎写不下，故去掉。 */
.rp-res-row { gap: 10px; }
.rp-extra { flex: 1; min-width: 0; }
/* （资源行的固定宽度类与「→」已随三列等分网格移除） */
.rp-task-row { display: flex; align-items: center; gap: 8px; font-size: 13px; padding: 7px 14px; background: var(--rt-row-alt); box-shadow: inset 0 -1px 0 var(--rt-row-rule); }
/* 行内网格：每个直接子元素占一列、等宽。
   这样「按钮型」（标签 + 完成 + 未完成）、「文本型」（标签 + 输入）、
   资源行（名称 + 变更前 + 变更后）都自动等分，半宽卡里也一样。 */
.rp-task-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  align-items: center;
}
/* 文本型的值输入占后两列 —— 列边界因此与「按钮型」的两颗单选严格对齐，
   专属行（理智剩余 / 本性像素 / 都市体力）也是 3 列网格，只是输入跨两列。 */
.rp-cell-wide { grid-column: 2 / 4; }
/* 资源行 / 自定义卡片的删除按钮：绝对定位到行外（与「日常」的删除按钮同一位置）。
   这样它既不占网格列，也不给行右侧留出空洞，三列才能真正铺满整行、与卡片头对齐。 */
/* 网格里的输入框必须撑满自己那一列：
   原来写 width: auto，会让 input 用浏览器默认宽度（约 20 字符），
   半宽卡里比列宽还大 —— 于是三个框互相压住、错位。 */
.rp-task-grid > input,
.rp-task-grid > select,
.rp-task-grid > .rp-inp {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
.rp-task-label { flex: 1; min-width: 0; line-height: 1.5; }
.rp-radio { font-size: 11px; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; opacity: 0.5; vertical-align: middle; flex: 1; }
.rp-radio input { display: none; }
.rp-radio-box { width: 12px; height: 12px; border: 2px solid var(--rt-radio); flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; align-self: center; }
.rp-radio input:checked + .rp-radio-box { background: var(--rt-inp-bg); border-color: var(--rt-radio); }
.rp-radio input:checked + .rp-radio-box::after { content: ''; width: 6px; height: 6px; background: var(--rt-radio); }
.rp-radio:has(input:checked) { opacity: 1; font-weight: 600; color: var(--rt-radio-checked); }
.rp-quick-bar { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; padding: 8px 14px; border-bottom: 1px solid var(--rt-row-rule); }
.rp-quick-label { font-size: 10px; color: var(--rt-ink-dim); font-family: var(--font-mono); margin-right: 2px; }
.rp-quick-group-label { display: block; width: 100%; margin-top: 4px; }
.rp-quick-btn { font-size: 11px; padding: 2px 8px; border: 1px solid var(--rt-btn-edge); cursor: pointer; font-family: var(--font-mono); margin: 1px 2px; color: var(--rt-ink); background: none; }
.rp-quick-btn:hover { background: var(--rt-btn-on-bg); color: var(--rt-btn-on-fg); }
.rp-lines { outline: none; font-size: 13px; line-height: 1.8; min-height: 24px; padding: 10px 14px; }
.rp-images { padding: 10px 14px; display: flex; flex-wrap: wrap; gap: 8px; }
.rp-img-wrap { position: relative; width: 100%; }
.rp-img { width: 100%; border: 1px solid var(--rt-img-edge); display: block; }
.rp-img-del { position: absolute; top: 4px; right: 4px; width: 20px; height: 20px; border: none; background: rgba(0,0,0,0.5); color: #fff; font-size: 14px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.rp-img-del:hover { background: rgba(200,0,0,0.8); }

/* ══════════════════════════════════════════════════════════════════
   汇报主题（内容皮肤）· 与背景彻底解耦

   画布类名 rp-theme-<id> 只决定「已有元素」的视觉表现：
     标题行 / 托管信息栏 / 卡片标题 / 任务行 / 单选 / 输入框 / 图片边框。
   画布底层（底色与图案）由背景配置单独负责、单独持久化 ——
   所以任意主题 × 任意背景都成立，换一个不会改动另一个。

   硬约束：不改布局。
     本段只用 color / background / border-color / box-shadow / 字重 /
     小字距 / 绝对定位伪元素，没有 padding / margin / 宽高 / font-size /
     display / flex / grid；不会换行、不会溢出、导出尺寸不变。
   导出走 html2canvas：只用渐变与边框，不用 clip-path / filter。
   ══════════════════════════════════════════════════════════════════ */

/* ── A. 经典简报：.rp-wrap 上的变量默认值就是这套外观，这里只做显式声明 ── */
.rp-theme-classic { color: var(--rt-ink); }

/* ── B1. 孤星 · 科研档案 ─────────────────────────────────────────────
   暖白纸面 + 深蓝档头铭牌 + 工业橙装订 —— 一份可查阅的正式任务档案。 */
.rp-theme-ls-archive {
  position: relative;
  color: #141b22;
  --rt-ink: #141b22;
  --rt-ink-dim: rgba(20, 27, 34, 0.5);
  --rt-title-fg: #101923;
  --rt-tab-edge: rgba(20, 27, 34, 0.32);
  --rt-tab-fg: #141b22;
  --rt-tab-on-bg: #101923;
  --rt-tab-on-fg: #e8e2d3;
  --rt-card-bg: rgba(255, 255, 255, 0.7);
  --rt-card-edge: rgba(20, 27, 34, 0.4);
  --rt-head-bg: #101923;
  --rt-head-fg: #e8e2d3;
  --rt-head-rule: #d87938;
  --rt-meta-bg: #101923;
  --rt-meta-fg: #e8e2d3;
  --rt-meta-edge: #101923;
  --rt-meta-bar: #d87938;
  --rt-inp-bg: #f6f1e7;
  --rt-inp-fg: #141b22;
  --rt-inp-edge: rgba(20, 27, 34, 0.22);
  --rt-radio: #101923;
  --rt-radio-checked: #101923;
  --rt-accent: #d87938;
  --rt-row-rule: rgba(20, 27, 34, 0.1);
  --rt-img-edge: rgba(20, 27, 34, 0.4);
  --rt-btn-edge: rgba(20, 27, 34, 0.3);
  --rt-btn-on-bg: #101923;
  --rt-btn-on-fg: #e8e2d3;
}
/* 装订脊：绝对定位在画布内边距里（24px），不占布局、不压文字。
   限定 .rp-wrap，避免主题缩略图也长出这条脊。 */
.rp-wrap.rp-theme-ls-archive::before {
  content: '';
  position: absolute;
  left: 13px; top: 20px; bottom: 20px;
  width: 5px;
  background: linear-gradient(180deg,
    #d87938 0, #d87938 118px,
    rgba(20, 27, 34, 0.18) 118px, rgba(20, 27, 34, 0.18) 100%);
  pointer-events: none;
}
/* 档头：标题行下一条深墨线（inset shadow，不增加高度） */
.rp-theme-ls-archive .rp-title-row { box-shadow: inset 0 -2px 0 #101923; }
/* 档案编号：绝对定位在标题行上方，不占布局 */
.rp-theme-ls-archive .rp-title-row::before {
  content: 'FILE TR-DAILY / OPERATION REPORT';
  position: absolute;
  left: 0; top: -10px;
  font-family: var(--font-mono);
  font-size: 8px;
  line-height: 1;
  letter-spacing: 2.4px;
  color: #71818a;
  pointer-events: none;
}
.rp-theme-ls-archive .rp-title { letter-spacing: 1.2px; }
.rp-theme-ls-archive .rp-meta { font-family: var(--font-mono); letter-spacing: 0.6px; }
.rp-theme-ls-archive .rp-meta .rp-inp { font-weight: 900; }
.rp-theme-ls-archive .rp-card-head { letter-spacing: 2.2px; }
.rp-theme-ls-archive .rp-card-head .rp-reset-sm { border-color: rgba(232, 226, 211, 0.45); }
.rp-theme-ls-archive .rp-task-label { font-weight: 600; letter-spacing: 0.3px; }

/* ── B2. 孤星 · 航天制图 ─────────────────────────────────────────────
   冷白图纸 + 工程线 + 坐标标记 —— 比科研档案更轻、更冷、更像制图稿。
   刻意不使用厚重实色大标题块。 */
.rp-theme-ls-drafting {
  position: relative;
  color: #16222c;
  --rt-ink: #16222c;
  --rt-ink-dim: rgba(22, 34, 44, 0.45);
  --rt-title-fg: #16222c;
  --rt-tab-edge: rgba(22, 34, 44, 0.28);
  --rt-tab-fg: #16222c;
  --rt-tab-on-bg: #2b6cb0;
  --rt-tab-on-fg: #ffffff;
  --rt-card-bg: rgba(255, 255, 255, 0.86);
  --rt-card-edge: rgba(22, 34, 44, 0.26);
  --rt-head-bg: #eef3f8;
  --rt-head-fg: #16222c;
  --rt-head-rule: rgba(22, 34, 44, 0.22);
  --rt-meta-bg: #f5f9fc;
  --rt-meta-fg: #16222c;
  --rt-meta-edge: rgba(22, 34, 44, 0.26);
  --rt-meta-bar: #2b6cb0;
  --rt-inp-bg: #ffffff;
  --rt-inp-fg: #16222c;
  --rt-inp-edge: rgba(22, 34, 44, 0.2);
  --rt-radio: #2b6cb0;
  --rt-radio-checked: #1b4f86;
  --rt-accent: #2b6cb0;
  --rt-row-rule: rgba(22, 34, 44, 0.08);
  --rt-img-edge: rgba(22, 34, 44, 0.28);
  --rt-btn-edge: rgba(22, 34, 44, 0.26);
  --rt-btn-on-bg: #2b6cb0;
  --rt-btn-on-fg: #ffffff;
}
/* 标题行：一条主线 + 一条偏移的淡蓝基准线（inset，不改高度） */
.rp-theme-ls-drafting .rp-title-row {
  box-shadow: inset 0 -1px 0 rgba(22, 34, 44, 0.42),
              inset 0 -4px 0 rgba(43, 108, 176, 0.14);
}
/* 制图编号：绝对定位在标题行上方 */
.rp-theme-ls-drafting .rp-title-row::before {
  content: 'DWG · TR-DAILY / REV.A';
  position: absolute;
  left: 0; top: -10px;
  font-family: var(--font-mono);
  font-size: 8px;
  line-height: 1;
  letter-spacing: 2.2px;
  color: #71818a;
  pointer-events: none;
}
.rp-theme-ls-drafting .rp-title { letter-spacing: 1.6px; }
/* 卡片：右上角坐标标记（绝对定位在卡片边框内侧，不占布局） */
.rp-theme-ls-drafting .rp-card { position: relative; }
.rp-theme-ls-drafting .rp-card::after {
  content: '';
  position: absolute;
  right: 5px; top: 5px;
  width: 9px; height: 9px;
  border-top: 1px solid rgba(43, 108, 176, 0.5);
  border-right: 1px solid rgba(43, 108, 176, 0.5);
  pointer-events: none;
}
.rp-theme-ls-drafting .rp-card-head { letter-spacing: 1.6px; }
.rp-theme-ls-drafting .rp-meta { letter-spacing: 0.5px; }
.rp-theme-ls-drafting .rp-task-label { letter-spacing: 0.2px; }

/* ── B3. 孤星 · 工业仪器 ─────────────────────────────────────────────
   浅灰白 + 实体面板 + 粗细分明的边缘 —— 更像一台设备的面板与状态区。 */
.rp-theme-ls-gauge {
  color: #101820;
  --rt-ink: #101820;
  --rt-ink-dim: rgba(16, 24, 32, 0.5);
  --rt-title-fg: #0c141a;
  --rt-tab-edge: rgba(16, 24, 32, 0.3);
  --rt-tab-fg: #101820;
  --rt-tab-on-bg: #18222c;
  --rt-tab-on-fg: #f2f4f2;
  --rt-card-bg: #fdfdfc;
  --rt-card-edge: rgba(16, 24, 32, 0.5);
  --rt-head-bg: #18222c;
  --rt-head-fg: #f2f4f2;
  --rt-head-rule: #d87938;
  --rt-meta-bg: #18222c;
  --rt-meta-fg: #f2f4f2;
  --rt-meta-edge: #18222c;
  --rt-meta-bar: #d87938;
  --rt-inp-bg: #f7f8f7;
  --rt-inp-fg: #101820;
  --rt-inp-edge: rgba(16, 24, 32, 0.3);
  --rt-radio: #101820;
  --rt-radio-checked: #101820;
  --rt-accent: #d87938;
  --rt-row-rule: rgba(16, 24, 32, 0.16);
  --rt-row-alt: rgba(16, 24, 32, 0.035);
  --rt-img-edge: rgba(16, 24, 32, 0.45);
  --rt-btn-edge: rgba(16, 24, 32, 0.3);
  --rt-btn-on-bg: #18222c;
  --rt-btn-on-fg: #f2f4f2;
}
/* 标题行：底部一条粗橙线，像面板的状态条 */
.rp-theme-ls-gauge .rp-title-row { box-shadow: inset 0 -3px 0 #d87938; }
.rp-theme-ls-gauge .rp-title { letter-spacing: 1px; }
/* 卡片标题：左侧状态块（在 14px 内边距里，不压字）+ 底部橙线 */
.rp-theme-ls-gauge .rp-card-head {
  box-shadow: inset 4px 0 0 #d87938,
              inset 0 -3px 0 #d87938;
}
.rp-theme-ls-gauge .rp-card-head .rp-reset-sm { border-color: rgba(242, 244, 242, 0.45); }
/* 信息栏：右端状态块 */
.rp-theme-ls-gauge .rp-meta { box-shadow: inset 5px 0 0 var(--rt-meta-bar), inset -5px 0 0 rgba(216, 121, 56, 0.55); }
.rp-theme-ls-gauge .rp-meta .rp-inp { font-weight: 900; font-variant-numeric: tabular-nums; }
.rp-theme-ls-gauge .rp-task-label { font-weight: 600; }

/* ── C1. P3R · 斜切海报 ─────────────────────────────────────────────
   整条深色标题带被一道斜切折成三级明度，末端用琥珀收口。
   琥珀只出现在「收口线 / 数字 / 角标」三处 —— 铺成大面积会盖住蓝白对比。
   斜切一律用线性渐变画（html2canvas 对 clip-path 不可靠）。 */
.rp-theme-p3r-poster {
  color: #0a1f42;
  --rt-ink: #0a1f42;
  --rt-ink-dim: rgba(10, 31, 66, 0.5);
  --rt-title-bg: linear-gradient(102deg,
    #071b3a 0, #071b3a 58%,
    #0f3a7a 58%, #0f3a7a 82%,
    #28b8f2 82%, #28b8f2 92%,
    #FFB01F 92%, #FFB01F 100%);
  --rt-title-fg: #f4f6fa;
  --rt-tab-edge: rgba(244, 246, 250, 0.45);
  --rt-tab-fg: #f4f6fa;
  --rt-tab-on-bg: #FFB01F;
  --rt-tab-on-fg: #071b3a;
  --rt-card-bg: rgba(255, 255, 255, 0.94);
  --rt-card-edge: transparent;
  --rt-head-bg: #1264c8;
  --rt-head-fg: #ffffff;
  --rt-head-rule: #FFB01F;
  --rt-meta-bg: #071b3a;
  --rt-meta-fg: #f4f6fa;
  --rt-meta-edge: #071b3a;
  --rt-meta-bar: #FFB01F;
  --rt-inp-bg: #f4f6fa;
  --rt-inp-fg: #071b3a;
  --rt-inp-edge: #28b8f2;
  --rt-radio: #1264c8;
  --rt-radio-checked: #1264c8;
  --rt-accent: #FFB01F;
  --rt-row-rule: rgba(10, 31, 66, 0.1);
  --rt-row-alt: rgba(40, 184, 242, 0.07);
  --rt-img-edge: rgba(18, 100, 200, 0.4);
  --rt-btn-edge: rgba(10, 31, 66, 0.22);
  --rt-btn-on-bg: #071b3a;
  --rt-btn-on-fg: #f4f6fa;
}
/* 标题行：琥珀收口 + 一条深色投影线，让色带看起来是「贴上去的纸」 */
.rp-theme-p3r-poster .rp-title-row {
  box-shadow: inset 0 -5px 0 #FFB01F, inset 0 -6px 0 rgba(7, 27, 58, 0.4);
}
.rp-theme-p3r-poster .rp-title { font-weight: 900; letter-spacing: -0.4px; }
/* 深色标题带上的「汇报人」标签要用浅色，否则读不出来 */
.rp-theme-p3r-poster .rp-title-row .rp-author-label { color: rgba(244, 246, 250, 0.66); }
.rp-theme-p3r-poster .rp-meta { letter-spacing: 0.4px; }
.rp-theme-p3r-poster .rp-meta .rp-inp { font-weight: 900; font-variant-numeric: tabular-nums; }
/* 卡片：白承载面 + 1px 轮廓代替边框 + 蓝色标题块与明黄底边 */
.rp-theme-p3r-poster .rp-card { box-shadow: 0 0 0 1px rgba(10, 31, 66, 0.12); }
.rp-theme-p3r-poster .rp-card-head {
  font-weight: 900;
  letter-spacing: 1.4px;
  box-shadow: inset 0 -4px 0 #FFB01F;
}
.rp-theme-p3r-poster .rp-card-head .rp-reset-sm { border-color: rgba(255, 255, 255, 0.5); }
.rp-theme-p3r-poster .rp-task-label { font-weight: 700; }

/* ── C2. P3R · 月相编辑 ─────────────────────────────────────────────
   冷白留白 + 月相轨迹 + 细线 —— 克制、精致的编辑设计，
   与斜切海报的区别是「没有大面积实色块」，而不是「少一点黄色」。 */
.rp-theme-p3r-lunar {
  position: relative;
  color: #10233f;
  --rt-ink: #10233f;
  --rt-ink-dim: rgba(16, 35, 63, 0.45);
  --rt-title-fg: #0a1f42;
  --rt-tab-edge: rgba(16, 35, 63, 0.22);
  --rt-tab-fg: #10233f;
  --rt-tab-on-bg: #0a1f42;
  --rt-tab-on-fg: #ffffff;
  --rt-card-bg: rgba(255, 255, 255, 0.94);
  --rt-card-edge: rgba(16, 35, 63, 0.16);
  --rt-head-bg: #f1f7fd;
  --rt-head-fg: #10233f;
  --rt-head-rule: rgba(40, 184, 242, 0.55);
  --rt-meta-bg: #eff6fd;
  --rt-meta-fg: #10233f;
  --rt-meta-edge: rgba(16, 35, 63, 0.16);
  --rt-meta-bar: #28b8f2;
  --rt-inp-bg: #ffffff;
  --rt-inp-fg: #10233f;
  --rt-inp-edge: rgba(16, 35, 63, 0.18);
  --rt-radio: #1264c8;
  --rt-radio-checked: #1264c8;
  --rt-accent: #28b8f2;
  --rt-row-rule: rgba(16, 35, 63, 0.07);
  --rt-img-edge: rgba(16, 35, 63, 0.2);
  --rt-btn-edge: rgba(16, 35, 63, 0.2);
  --rt-btn-on-bg: #0a1f42;
  --rt-btn-on-fg: #ffffff;
}
/* 标题行：一条青色细线；月相藏在标题行上方，做减法而不是铺色块 */
.rp-theme-p3r-lunar .rp-title-row { box-shadow: inset 0 -1px 0 rgba(40, 184, 242, 0.7); }
.rp-theme-p3r-lunar .rp-title { letter-spacing: 1.4px; }
.rp-theme-p3r-lunar .rp-title-row::after {
  content: '';
  position: absolute;
  right: 0; top: -12px;
  width: 12px; height: 12px;
  border-radius: 0;
  background: radial-gradient(circle at 70% 50%,
    transparent 0, transparent 42%,
    rgba(40, 184, 242, 0.75) 43%, rgba(40, 184, 242, 0.75) 100%);
  pointer-events: none;
}
/* 卡片：左侧青色细条（在 14px 内边距里，不压字）+ 极轻轮廓 */
.rp-theme-p3r-lunar .rp-card { box-shadow: 0 0 0 1px rgba(16, 35, 63, 0.06); }
.rp-theme-p3r-lunar .rp-card-head { box-shadow: inset 3px 0 0 #28b8f2; letter-spacing: 1.2px; }
.rp-theme-p3r-lunar .rp-meta { letter-spacing: 0.4px; }
.rp-theme-p3r-lunar .rp-task-label { font-weight: 500; }

/* ── C3. P3R · 都市拼贴 ─────────────────────────────────────────────
   留白 + 错位小色块：标题不带底色，只用左缘一条深蓝块与底部细线定位；
   色块全部落在角上与行尾，像贴上去的标签。与「斜切海报」的整条深色带
   刻意走反方向 —— 两套不再只差一个黄色。 */
.rp-theme-p3r-tiles {
  color: #0a1f42;
  --rt-ink: #0a1f42;
  --rt-ink-dim: rgba(10, 31, 66, 0.5);
  --rt-title-bg: transparent;
  --rt-title-fg: #0a1f42;
  --rt-tab-edge: rgba(10, 31, 66, 0.32);
  --rt-tab-fg: #0a1f42;
  --rt-tab-on-bg: #0a1f42;
  --rt-tab-on-fg: #f4f6fa;
  --rt-card-bg: #ffffff;
  --rt-card-edge: rgba(10, 31, 66, 0.16);
  --rt-head-bg: #eef3fb;
  --rt-head-fg: #0a1f42;
  --rt-head-rule: #1264c8;
  --rt-meta-bg: #f1f6fd;
  --rt-meta-fg: #0a1f42;
  --rt-meta-edge: rgba(10, 31, 66, 0.16);
  --rt-meta-bar: #FFB01F;
  --rt-inp-bg: #ffffff;
  --rt-inp-fg: #0a1f42;
  --rt-inp-edge: #28b8f2;
  --rt-radio: #1264c8;
  --rt-radio-checked: #1264c8;
  --rt-accent: #1264c8;
  --rt-row-rule: rgba(10, 31, 66, 0.12);
  --rt-row-alt: rgba(40, 184, 242, 0.06);
  --rt-img-edge: rgba(10, 31, 66, 0.3);
  --rt-btn-edge: rgba(10, 31, 66, 0.22);
  --rt-btn-on-bg: #0a1f42;
  --rt-btn-on-fg: #f4f6fa;
}
/* 标题行：左缘深蓝块 + 底部细线，不铺底色 */
.rp-theme-p3r-tiles .rp-title-row {
  box-shadow: inset 8px 0 0 #0a1f42, inset 0 -1px 0 rgba(10, 31, 66, 0.2);
}
.rp-theme-p3r-tiles .rp-title { font-weight: 900; letter-spacing: 0.6px; }
.rp-theme-p3r-tiles .rp-meta .rp-inp { font-weight: 900; font-variant-numeric: tabular-nums; }
/* 卡片：右上角琥珀小方块（贴纸感）+ 卡片头浅蓝面、左缘蓝条与蓝底线 */
.rp-theme-p3r-tiles .rp-card { position: relative; }
.rp-theme-p3r-tiles .rp-card::after {
  content: '';
  position: absolute;
  right: 0; top: 0;
  width: 14px; height: 14px;
  background: #FFB01F;
  pointer-events: none;
}
.rp-theme-p3r-tiles .rp-card-head {
  font-weight: 800;
  letter-spacing: 1.6px;
  box-shadow: inset 3px 0 0 #1264c8, inset 0 -2px 0 #1264c8;
}
.rp-theme-p3r-tiles .rp-card-head .rp-reset-sm { border-color: rgba(10, 31, 66, 0.35); }
.rp-theme-p3r-tiles .rp-task-label { font-weight: 600; }

/* ── D1. 终末地 · 台账 ─────────────────────────────────────────────
   工业工作台：纸白承载面 + 墨色信息栏 + 唯一强调色 lime。
   lime 只做「标记」（左边缘状态条 / 卡片标题左侧条），不做文字色；
   编号与数字用等宽数字排。切角在这里用不了（导出可靠性），
   改用伪元素三色条与细线表达「这是一份记录」。 */
.rp-theme-ef-ledger {
  position: relative;
  color: #161616;
  --rt-ink: #161616;
  --rt-ink-dim: rgba(22, 22, 22, 0.55);
  --rt-title-fg: #161616;
  --rt-tab-edge: rgba(22, 22, 22, 0.32);
  --rt-tab-fg: #161616;
  --rt-tab-on-bg: #161616;
  --rt-tab-on-fg: #F4F4F2;
  --rt-card-bg: #FFFFFF;
  --rt-card-edge: #D9D9D6;
  --rt-head-bg: #161616;
  --rt-head-fg: #EDEDED;
  --rt-head-rule: #B8FF3D;
  --rt-meta-bg: #161616;
  --rt-meta-fg: #EDEDED;
  --rt-meta-edge: #161616;
  --rt-meta-bar: #B8FF3D;
  --rt-inp-bg: #FFFFFF;
  --rt-inp-fg: #161616;
  --rt-inp-edge: #D9D9D6;
  --rt-radio: #161616;
  --rt-radio-checked: #161616;
  --rt-accent: #161616;
  --rt-row-rule: #E4E4E0;
  --rt-row-alt: transparent;
  --rt-img-edge: #D9D9D6;
  --rt-btn-edge: #161616;
  --rt-btn-on-bg: #161616;
  --rt-btn-on-fg: #F4F4F2;
}
/* 屏幕开始的三色条：绝对定位在画布内边距里，不占布局 */
.rp-wrap.rp-theme-ef-ledger::before {
  content: '';
  position: absolute;
  left: 24px; right: 24px; top: 6px;
  height: 3px;
  background: linear-gradient(90deg,
    #FF00F0 0, #FF00F0 33.33%,
    #B8FF3D 33.33%, #B8FF3D 66.66%,
    #00FFA2 66.66%, #00FFA2 100%);
  pointer-events: none;
}
/* 眉标：`//` + 宽体大写字距（8px 小字，落在标题行上方） */
.rp-theme-ef-ledger .rp-title-row::before,
.rp-theme-ef-nightshift .rp-title-row::before {
  content: '// DAILY RECORD';
  position: absolute;
  left: 0; top: -11px;
  font-family: var(--font-mono);
  font-size: 8px;
  line-height: 1;
  letter-spacing: 2.4px;
  pointer-events: none;
}
.rp-theme-ef-ledger .rp-title-row::before { color: #5C5C5C; }
.rp-theme-ef-nightshift .rp-title-row::before { color: #A3A3A3; }
.rp-theme-ef-ledger .rp-title { font-weight: 800; letter-spacing: 0.4px; }
/* 信息栏：深色命令栏 + 等宽数字（数字是真实数据，用等宽排） */
.rp-theme-ef-ledger .rp-meta { font-family: var(--font-mono); letter-spacing: 0.06em; }
.rp-theme-ef-ledger .rp-meta .rp-inp {
  font-family: var(--font-mono);
  font-weight: 900;
  font-variant-numeric: tabular-nums;
}
/* 卡片标题：左侧一条 lime 状态条（在 14px 内边距里，不压字） */
.rp-theme-ef-ledger .rp-card-head {
  letter-spacing: 1.6px;
  box-shadow: inset 4px 0 0 #B8FF3D;
}
.rp-theme-ef-ledger .rp-card-head .rp-reset-sm { border-color: rgba(237, 237, 237, 0.45); }
.rp-theme-ef-ledger .rp-task-label { font-weight: 600; letter-spacing: 0.02em; }
.rp-theme-ef-ledger .rp-task-row { box-shadow: inset 0 -1px 0 var(--rt-row-rule); }

/* ── D2. 终末地 · 夜班 ─────────────────────────────────────────────
   同一套语法换成石墨黑：承载面是 #222 的板，文字浅墨，lime 仍是
   唯一强调色（深色里它可以当线）。信息栏与卡片头比板更深一档。 */
.rp-theme-ef-nightshift {
  position: relative;
  color: #EDEDED;
  /* 暗色主题：缩略图用石墨底，一眼看出它要配深色画布 */
  --rt-canvas: #191919;
  --rt-ink: #EDEDED;
  --rt-ink-dim: rgba(237, 237, 237, 0.55);
  --rt-title-bg: #191919;
  --rt-title-fg: #EDEDED;
  --rt-tab-edge: rgba(237, 237, 237, 0.28);
  --rt-tab-fg: #EDEDED;
  --rt-tab-on-bg: #B8FF3D;
  --rt-tab-on-fg: #161616;
  --rt-card-bg: #222222;
  --rt-card-edge: #353535;
  --rt-head-bg: #0F0F0F;
  --rt-head-fg: #EDEDED;
  --rt-head-rule: #B8FF3D;
  --rt-meta-bg: #0F0F0F;
  --rt-meta-fg: #EDEDED;
  --rt-meta-edge: #353535;
  --rt-meta-bar: #B8FF3D;
  --rt-inp-bg: #2E2E2E;
  --rt-inp-fg: #EDEDED;
  --rt-inp-edge: #4A4A4A;
  --rt-radio: #B8FF3D;
  --rt-radio-checked: #B8FF3D;
  --rt-accent: #B8FF3D;
  --rt-row-rule: #2E2E2E;
  --rt-row-alt: transparent;
  --rt-img-edge: #3A3A3A;
  --rt-btn-edge: #4A4A4A;
  --rt-btn-on-bg: #B8FF3D;
  --rt-btn-on-fg: #161616;
}
.rp-wrap.rp-theme-ef-nightshift::before {
  content: '';
  position: absolute;
  left: 24px; right: 24px; top: 6px;
  height: 3px;
  background: linear-gradient(90deg,
    #FF00F0 0, #FF00F0 33.33%,
    #B8FF3D 33.33%, #B8FF3D 66.66%,
    #00FFA2 66.66%, #00FFA2 100%);
  pointer-events: none;
}
.rp-theme-ef-nightshift .rp-title { font-weight: 800; letter-spacing: 0.4px; }
.rp-theme-ef-nightshift .rp-meta { font-family: var(--font-mono); letter-spacing: 0.06em; }
.rp-theme-ef-nightshift .rp-meta .rp-inp {
  font-family: var(--font-mono);
  font-weight: 900;
  font-variant-numeric: tabular-nums;
}
.rp-theme-ef-nightshift .rp-card-head {
  letter-spacing: 1.6px;
  box-shadow: inset 4px 0 0 #B8FF3D;
}
.rp-theme-ef-nightshift .rp-card-head .rp-reset-sm { border-color: rgba(237, 237, 237, 0.45); }
.rp-theme-ef-nightshift .rp-task-label { font-weight: 600; letter-spacing: 0.02em; }
.rp-theme-ef-nightshift .rp-task-row { box-shadow: inset 0 -1px 0 var(--rt-row-rule); }

/* ── D3. 终末地 · 工单 ─────────────────────────────────────────────
   白纸表格：与「台账」的区别不是深浅，而是结构 —— 卡片与行都是 1px
   墨色实线（表格感），信息栏反过来改成浅底墨字；lime 仍只做标记。 */
.rp-theme-ef-workorder {
  position: relative;
  color: #161616;
  --rt-ink: #161616;
  --rt-ink-dim: rgba(22, 22, 22, 0.5);
  --rt-title-fg: #161616;
  --rt-tab-edge: #161616;
  --rt-tab-fg: #161616;
  --rt-tab-on-bg: #161616;
  --rt-tab-on-fg: #F4F4F2;
  --rt-card-bg: #FFFFFF;
  --rt-card-edge: #161616;
  --rt-head-bg: #161616;
  --rt-head-fg: #F4F4F2;
  --rt-head-rule: #B8FF3D;
  --rt-meta-bg: #F4F4F2;
  --rt-meta-fg: #161616;
  --rt-meta-edge: #161616;
  --rt-meta-bar: #161616;
  --rt-inp-bg: #FFFFFF;
  --rt-inp-fg: #161616;
  --rt-inp-edge: #161616;
  --rt-radio: #161616;
  --rt-radio-checked: #161616;
  --rt-accent: #161616;
  --rt-row-rule: #161616;
  --rt-row-alt: transparent;
  --rt-img-edge: #161616;
  --rt-btn-edge: #161616;
  --rt-btn-on-bg: #161616;
  --rt-btn-on-fg: #F4F4F2;
}
.rp-wrap.rp-theme-ef-workorder::before {
  content: '';
  position: absolute;
  left: 24px; right: 24px; top: 6px;
  height: 3px;
  background: linear-gradient(90deg,
    #FF00F0 0, #FF00F0 33.33%,
    #B8FF3D 33.33%, #B8FF3D 66.66%,
    #00FFA2 66.66%, #00FFA2 100%);
  pointer-events: none;
}
/* 眉标：工单 / 编号栏 */
.rp-theme-ef-workorder .rp-title-row::before {
  content: '// WORK ORDER / NO.';
  position: absolute;
  left: 0; top: -11px;
  font-family: var(--font-mono);
  font-size: 8px;
  line-height: 1;
  letter-spacing: 2.2px;
  color: #5C5C5C;
  pointer-events: none;
}
.rp-theme-ef-workorder .rp-title { font-weight: 800; letter-spacing: 1.2px; }
.rp-theme-ef-workorder .rp-meta { font-family: var(--font-mono); letter-spacing: 0.08em; }
.rp-theme-ef-workorder .rp-meta .rp-inp {
  font-family: var(--font-mono);
  font-weight: 900;
  font-variant-numeric: tabular-nums;
}
.rp-theme-ef-workorder .rp-card-head {
  letter-spacing: 1.4px;
  box-shadow: inset 4px 0 0 #B8FF3D;
}
.rp-theme-ef-workorder .rp-card-head .rp-reset-sm { border-color: rgba(244, 244, 242, 0.5); }
.rp-theme-ef-workorder .rp-task-label { font-weight: 700; letter-spacing: 0.02em; }
/* 任务行：实线分隔 + 左缘一条编号刻度（绝对定位，不占布局） */
.rp-theme-ef-workorder .rp-task-row {
  position: relative;
  box-shadow: inset 0 -1px 0 var(--rt-row-rule);
}
.rp-theme-ef-workorder .rp-task-row::before {
  content: '';
  position: absolute;
  left: 0; top: 6px; bottom: 6px;
  width: 2px;  background: rgba(22, 22, 22, 0.18);
  pointer-events: none;
}

/* ══════════════════════════════════════════════════════════════════
   孤星 / P3R：形状化装饰（保持原版风格，只加「形」不加尺寸）

   全部是绝对定位伪元素 —— 不占布局、不改导出尺寸，也不使用
   clip-path / filter（html2canvas 不可靠）。
   ══════════════════════════════════════════════════════════════════ */

/* 科研档案：卡片右上角的档案编号 */
.rp-theme-ls-archive .rp-card { position: relative; }
.rp-theme-ls-archive .rp-card::after {
  content: 'FILE';
  position: absolute;
  right: 7px; top: 5px;
  font-family: var(--font-mono);
  font-size: 8px;
  line-height: 1;
  letter-spacing: 2.4px;
  color: rgba(20, 27, 34, 0.3);
  pointer-events: none;
}

/* 航天制图：标题行下方的制图基准刻度 */
.rp-theme-ls-drafting .rp-title-row::after {
  content: '';
  position: absolute;
  left: 0; right: 0; bottom: -5px;
  height: 2px;
  background: repeating-linear-gradient(90deg,
    rgba(43, 108, 176, 0.55) 0, rgba(43, 108, 176, 0.55) 1px,
    transparent 1px, transparent 8px);
  pointer-events: none;
}

/* 工业仪器：卡片标题右端的刻度块 */
.rp-theme-ls-gauge .rp-card-head { position: relative; }
.rp-theme-ls-gauge .rp-card-head::after {
  content: '';
  position: absolute;
  right: 0; top: 0; bottom: 0;
  width: 20px;
  background: repeating-linear-gradient(90deg,
    rgba(242, 244, 242, 0.45) 0, rgba(242, 244, 242, 0.45) 1px,
    transparent 1px, transparent 4px);
  pointer-events: none;
}

/* 斜切海报：卡片右上角的实心琥珀角标（三角用渐变画，导出可靠） */
.rp-theme-p3r-poster .rp-card { position: relative; }
.rp-theme-p3r-poster .rp-card::after {
  content: '';
  position: absolute;
  right: 0; top: 0;
  width: 22px; height: 22px;
  background: linear-gradient(225deg,
    #FFB01F 0, #FFB01F 50%,
    rgba(255, 176, 31, 0.28) 50%, rgba(255, 176, 31, 0.28) 62%,
    transparent 62%);
  pointer-events: none;
}

/* 月相编辑：标题行右端的细刻度（月相轨迹的收尾） */
.rp-theme-p3r-lunar .rp-title-row::before {
  content: '';
  position: absolute;
  right: 0; bottom: -6px;
  width: 64px; height: 2px;
  background: repeating-linear-gradient(90deg,
    rgba(16, 35, 63, 0.35) 0, rgba(16, 35, 63, 0.35) 1px,
    transparent 1px, transparent 5px);
  pointer-events: none;
}

/* 都市拼贴：任务行右端的错位小色块 */
.rp-theme-p3r-tiles .rp-task-row { position: relative; }
.rp-theme-p3r-tiles .rp-task-row::after {
  content: '';
  position: absolute;
  right: 6px; bottom: 4px;
  width: 10px; height: 3px;
  background: rgba(18, 100, 200, 0.55);
  pointer-events: none;
}

/* ══════════════════════════════════════════════════════════════════
   各风格扩充套（每族 8 套）：变量块 + 结构语言
   变量只决定颜色；结构差异靠 border-style / inset 阴影 / 不占布局的伪元素表达。
   瑞士族用 .rp-wrap. 前缀，把字重压回 400 / 700（压过下面的字体基线）。
   ══════════════════════════════════════════════════════════════════ */
/* ── 孤星 · 规格卡：双层细框 + 右上编号块 ── */
.rp-theme-ls-spec {
  position: relative;
  color: #141b22;
  --rt-canvas: #f7f4ec;
  --rt-ink: #141b22;
  --rt-ink-dim: rgba(20,27,34,0.5);
  --rt-title-bg: transparent;
  --rt-title-fg: #141b22;
  --rt-tab-edge: rgba(20,27,34,0.55);
  --rt-tab-fg: #141b22;
  --rt-tab-on-bg: #141b22;
  --rt-tab-on-fg: #f7f4ec;
  --rt-card-bg: rgba(255,255,255,0.72);
  --rt-card-edge: rgba(20,27,34,0.55);
  --rt-head-bg: #f1ece0;
  --rt-head-fg: #141b22;
  --rt-head-rule: #141b22;
  --rt-meta-bg: #f7f4ec;
  --rt-meta-fg: #141b22;
  --rt-meta-edge: #141b22;
  --rt-meta-bar: #d87938;
  --rt-inp-bg: #ffffff;
  --rt-inp-fg: #141b22;
  --rt-inp-edge: rgba(20,27,34,0.35);
  --rt-radio: #141b22;
  --rt-radio-checked: #d87938;
  --rt-accent: #d87938;
  --rt-row-rule: rgba(20,27,34,0.18);
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(20,27,34,0.35);
  --rt-btn-edge: #141b22;
  --rt-btn-on-bg: #141b22;
  --rt-btn-on-fg: #f7f4ec;
}
.rp-theme-ls-spec .rp-card { box-shadow: inset 0 0 0 1px rgba(20,27,34,0.55), inset 0 0 0 4px rgba(255,255,255,0.9), inset 0 0 0 5px rgba(20,27,34,0.22); }
.rp-theme-ls-spec .rp-card-head { position: relative; }
.rp-theme-ls-spec .rp-card-head::after {
  content: ''; position: absolute; right: 10px; top: 5px;
  width: 16px; height: 16px; background: #141b22;
  box-shadow: inset 0 0 0 3px rgba(247,244,236,0.9); pointer-events: none;
}
.rp-theme-ls-spec .rp-task-row { box-shadow: inset 0 -1px 0 var(--rt-row-rule); }

/* ── 孤星 · 值班日志：整宽深色条 + 逐行实线 ── */
.rp-theme-ls-log {
  position: relative;
  color: #141b22;
  --rt-canvas: #f6f2e8;
  --rt-ink: #141b22;
  --rt-ink-dim: rgba(20,27,34,0.5);
  --rt-title-bg: transparent;
  --rt-title-fg: #141b22;
  --rt-tab-edge: rgba(20,27,34,0.5);
  --rt-tab-fg: #141b22;
  --rt-tab-on-bg: #101923;
  --rt-tab-on-fg: #e8e2d3;
  --rt-card-bg: #fbf8f0;
  --rt-card-edge: rgba(20,27,34,0.18);
  --rt-head-bg: #101923;
  --rt-head-fg: #e8e2d3;
  --rt-head-rule: #101923;
  --rt-meta-bg: #efe9dc;
  --rt-meta-fg: #141b22;
  --rt-meta-edge: rgba(20,27,34,0.4);
  --rt-meta-bar: #d87938;
  --rt-inp-bg: #ffffff;
  --rt-inp-fg: #141b22;
  --rt-inp-edge: rgba(20,27,34,0.3);
  --rt-radio: #141b22;
  --rt-radio-checked: #d87938;
  --rt-accent: #d87938;
  --rt-row-rule: rgba(20,27,34,0.14);
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(20,27,34,0.3);
  --rt-btn-edge: #141b22;
  --rt-btn-on-bg: #101923;
  --rt-btn-on-fg: #e8e2d3;
}
.rp-theme-ls-log .rp-card-head { letter-spacing: 2.4px; }
.rp-theme-ls-log .rp-card-head .rp-reset-sm { border-color: rgba(232,226,211,0.5); }
.rp-theme-ls-log .rp-task-row { border-bottom: 1px solid var(--rt-row-rule); box-shadow: inset 3px 0 0 rgba(20,27,34,0.1); }
.rp-theme-ls-log .rp-task-row:last-child { border-bottom: none; }

/* ── 孤星 · 电路图：虚线边框 + 节点圆点 ── */
.rp-theme-ls-schematic {
  position: relative;
  color: #122029;
  --rt-canvas: #f5f8f8;
  --rt-ink: #122029;
  --rt-ink-dim: rgba(18,32,41,0.5);
  --rt-title-bg: transparent;
  --rt-title-fg: #122029;
  --rt-tab-edge: rgba(18,32,41,0.5);
  --rt-tab-fg: #122029;
  --rt-tab-on-bg: #122029;
  --rt-tab-on-fg: #f5f8f8;
  --rt-card-bg: transparent;
  --rt-card-edge: rgba(18,32,41,0.5);
  --rt-head-bg: transparent;
  --rt-head-fg: #122029;
  --rt-head-rule: #122029;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #122029;
  --rt-meta-edge: rgba(18,32,41,0.5);
  --rt-meta-bar: transparent;
  --rt-inp-bg: #ffffff;
  --rt-inp-fg: #122029;
  --rt-inp-edge: rgba(18,32,41,0.3);
  --rt-radio: #122029;
  --rt-radio-checked: #d87938;
  --rt-accent: #d87938;
  --rt-row-rule: rgba(18,32,41,0.14);
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(18,32,41,0.3);
  --rt-btn-edge: #122029;
  --rt-btn-on-bg: #122029;
  --rt-btn-on-fg: #f5f8f8;
}
.rp-theme-ls-schematic .rp-card { border-style: dashed; }
.rp-theme-ls-schematic .rp-card-head { border-bottom-style: dashed; }
.rp-theme-ls-schematic .rp-task-row { position: relative; }
.rp-theme-ls-schematic .rp-task-row::after {
  content: ''; position: absolute; left: -5px; top: calc(50% - 2px);
  width: 4px; height: 4px; border-radius: 0;
  background: #d87938; pointer-events: none;
}

/* ── 孤星 · 货运单：表格式横线 + 单号斜纹块 ── */
.rp-theme-ls-manifest {
  position: relative;
  color: #161b1f;
  --rt-canvas: #f7f6f1;
  --rt-ink: #161b1f;
  --rt-ink-dim: rgba(22,27,31,0.5);
  --rt-title-bg: transparent;
  --rt-title-fg: #161b1f;
  --rt-tab-edge: rgba(22,27,31,0.5);
  --rt-tab-fg: #161b1f;
  --rt-tab-on-bg: #161b1f;
  --rt-tab-on-fg: #f7f6f1;
  --rt-card-bg: #ffffff;
  --rt-card-edge: rgba(22,27,31,0.45);
  --rt-head-bg: #eeeee8;
  --rt-head-fg: #161b1f;
  --rt-head-rule: #161b1f;
  --rt-meta-bg: #f2f1ea;
  --rt-meta-fg: #161b1f;
  --rt-meta-edge: rgba(22,27,31,0.45);
  --rt-meta-bar: #71818a;
  --rt-inp-bg: #ffffff;
  --rt-inp-fg: #161b1f;
  --rt-inp-edge: rgba(22,27,31,0.3);
  --rt-radio: #161b1f;
  --rt-radio-checked: #161b1f;
  --rt-accent: #d87938;
  --rt-row-rule: rgba(22,27,31,0.14);
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(22,27,31,0.3);
  --rt-btn-edge: #161b1f;
  --rt-btn-on-bg: #161b1f;
  --rt-btn-on-fg: #f7f6f1;
}
.rp-theme-ls-manifest .rp-card { box-shadow: inset 0 0 0 1px rgba(22,27,31,0.45), inset 0 2px 0 #161b1f; }
.rp-theme-ls-manifest .rp-task-row { border-bottom: 1px solid var(--rt-row-rule); }
.rp-theme-ls-manifest .rp-card-head { position: relative; }
.rp-theme-ls-manifest .rp-card-head::after {
  content: ''; position: absolute; right: 12px; top: 6px;
  width: 44px; height: 8px;
  background: repeating-linear-gradient(90deg, rgba(22,27,31,0.45) 0, rgba(22,27,31,0.45) 1px, transparent 1px, transparent 4px);
  pointer-events: none;
}

/* ── 孤星 · 终端（暗）：深蓝底 + 冷白字 + 扫描线 ── */
.rp-theme-ls-terminal {
  position: relative;
  color: #e8e2d3;
  --rt-canvas: #101923;
  --rt-ink: #e8e2d3;
  --rt-ink-dim: rgba(232,226,211,0.55);
  --rt-title-bg: #0b121a;
  --rt-title-fg: #e8e2d3;
  --rt-tab-edge: rgba(232,226,211,0.35);
  --rt-tab-fg: #e8e2d3;
  --rt-tab-on-bg: #d87938;
  --rt-tab-on-fg: #101923;
  --rt-card-bg: #16212d;
  --rt-card-edge: #25323f;
  --rt-head-bg: #0b121a;
  --rt-head-fg: #e8e2d3;
  --rt-head-rule: rgba(232,226,211,0.22);
  --rt-meta-bg: #0b121a;
  --rt-meta-fg: #e8e2d3;
  --rt-meta-edge: rgba(232,226,211,0.3);
  --rt-meta-bar: #d87938;
  --rt-inp-bg: #1d2a38;
  --rt-inp-fg: #e8e2d3;
  --rt-inp-edge: rgba(232,226,211,0.28);
  --rt-radio: #e8e2d3;
  --rt-radio-checked: #d87938;
  --rt-accent: #d87938;
  --rt-row-rule: rgba(232,226,211,0.12);
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(232,226,211,0.2);
  --rt-btn-edge: rgba(232,226,211,0.35);
  --rt-btn-on-bg: #d87938;
  --rt-btn-on-fg: #101923;
}
.rp-theme-ls-terminal .rp-card-head { letter-spacing: 2px; }
.rp-theme-ls-terminal .rp-card-head .rp-reset-sm { border-color: rgba(232,226,211,0.4); }
.rp-theme-ls-terminal .rp-title-row { position: relative; }
.rp-theme-ls-terminal .rp-title-row::before {
  content: '// TERMINAL'; position: absolute; left: 0; top: -10px;
  font-size: 8px; line-height: 1; letter-spacing: 2.2px; color: #d87938;
  pointer-events: none;
}
.rp-theme-ls-terminal .rp-task-row {
  background-image: repeating-linear-gradient(180deg, rgba(232,226,211,0.03) 0, rgba(232,226,211,0.03) 1px, transparent 1px, transparent 3px);
}

/* ── P3R · 夜间数据：深海军蓝承载面 + 青色刻度 + 琥珀只标关键数字 ──
   深色主题自带完整承载面，配任意画布背景都能读；
   与终末地「夜班」（石墨黑 + lime）的区别是这里的蓝底与青色数据刻度。
   不再沿用「斜切分割」的蓝白硬切 —— 那套和「斜切海报」几乎同构。 */
.rp-theme-p3r-cut {
  position: relative;
  color: #e8f1fb;
  --rt-canvas: #06162c;
  --rt-ink: #e8f1fb;
  --rt-ink-dim: rgba(232,241,251,0.6);
  --rt-title-bg: linear-gradient(90deg, #071b3a 0%, #071b3a 66%, #0f3a7a 66%, #0f3a7a 100%);
  --rt-title-fg: #f4f6fa;
  --rt-tab-edge: rgba(232,241,251,0.45);
  --rt-tab-fg: #e8f1fb;
  --rt-tab-on-bg: #28b8f2;
  --rt-tab-on-fg: #06162c;
  --rt-card-bg: #0b2242;
  --rt-card-edge: rgba(40,184,242,0.3);
  --rt-head-bg: #0f2c56;
  --rt-head-fg: #e8f1fb;
  --rt-head-rule: #28b8f2;
  --rt-meta-bg: #071e3c;
  --rt-meta-fg: #e8f1fb;
  --rt-meta-edge: rgba(40,184,242,0.3);
  --rt-meta-bar: #FFB01F;
  --rt-inp-bg: #0a1c33;
  --rt-inp-fg: #e8f1fb;
  --rt-inp-edge: rgba(40,184,242,0.4);
  --rt-radio: #28b8f2;
  --rt-radio-checked: #FFB01F;
  --rt-accent: #FFB01F;
  --rt-row-rule: rgba(40,184,242,0.16);
  --rt-row-alt: rgba(40,184,242,0.05);
  --rt-img-edge: rgba(40,184,242,0.3);
  --rt-btn-edge: rgba(232,241,251,0.4);
  --rt-btn-on-bg: #28b8f2;
  --rt-btn-on-fg: #06162c;
}

/* ── 终末地 · 舱单：表头铭牌 + 三色短线 ── */
.rp-theme-ef-coldstore {
  position: relative;
  color: #102836;
  --rt-ink: #102836;
  --rt-ink-dim: rgba(16, 40, 54, 0.55);
  --rt-title-fg: #102836;
  --rt-tab-edge: rgba(16, 40, 54, 0.30);
  --rt-tab-fg: #102836;
  --rt-tab-on-bg: #102836;
  --rt-tab-on-fg: #F2F8FA;
  --rt-card-bg: #FFFFFF;
  --rt-card-edge: #CBD9DE;
  --rt-head-bg: #102836;
  --rt-head-fg: #E8F2F6;
  --rt-head-rule: #7DE6FF;
  --rt-meta-bg: #102836;
  --rt-meta-fg: #E8F2F6;
  --rt-meta-edge: #102836;
  --rt-meta-bar: #7DE6FF;
  --rt-inp-bg: #FFFFFF;
  --rt-inp-fg: #102836;
  --rt-inp-edge: #CBD9DE;
  --rt-radio: #102836;
  --rt-radio-checked: #102836;
  --rt-accent: #7DE6FF;
  --rt-row-rule: #DCE7EB;
  --rt-row-alt: transparent;
  --rt-img-edge: #CBD9DE;
  --rt-btn-edge: #102836;
  --rt-btn-on-bg: #102836;
  --rt-btn-on-fg: #F2F8FA;
}
/* 屏幕开始的三色条 */
.rp-wrap.rp-theme-ef-coldstore::before {
  content: '';
  position: absolute;
  left: 24px; right: 24px; top: 6px;
  height: 3px;
  background: linear-gradient(90deg, #FF00F0 0, #FF00F0 33.33%, #7DE6FF 33.33%, #7DE6FF 66.66%, #00FFA2 66.66%, #00FFA2 100%);
  pointer-events: none;
}
/* 眉标 */
.rp-theme-ef-coldstore .rp-title-row::before {
  content: '// DAILY RECORD';
  position: absolute;
  left: 0; top: -11px;
  font-family: var(--font-mono);
  font-size: 8px;
  line-height: 1;
  letter-spacing: 2.4px;
  color: #5A707C;
  pointer-events: none;
}
.rp-theme-ef-coldstore .rp-meta { font-family: var(--font-mono); letter-spacing: 0.06em; }
.rp-theme-ef-coldstore .rp-meta .rp-inp { font-variant-numeric: tabular-nums; font-weight: 900; }
.rp-theme-ef-coldstore .rp-title { font-weight: 800; letter-spacing: 0.4px; }

.rp-theme-ef-hatch {
  position: relative;
  color: #3C2C14;
  --rt-ink: #3C2C14;
  --rt-ink-dim: rgba(60, 44, 20, 0.58);
  --rt-title-fg: #3C2C14;
  --rt-tab-edge: rgba(60, 44, 20, 0.30);
  --rt-tab-fg: #3C2C14;
  --rt-tab-on-bg: #3C2C14;
  --rt-tab-on-fg: #FBF8F1;
  --rt-card-bg: #FFFDF7;
  --rt-card-edge: #D8CDB6;
  --rt-head-bg: #3C2C14;
  --rt-head-fg: #F5EDDD;
  --rt-head-rule: #FFB31F;
  --rt-meta-bg: #3C2C14;
  --rt-meta-fg: #F5EDDD;
  --rt-meta-edge: #3C2C14;
  --rt-meta-bar: #FFB31F;
  --rt-inp-bg: #FFFDF7;
  --rt-inp-fg: #3C2C14;
  --rt-inp-edge: #D8CDB6;
  --rt-radio: #3C2C14;
  --rt-radio-checked: #3C2C14;
  --rt-accent: #FFB31F;
  --rt-row-rule: #E7DECB;
  --rt-row-alt: transparent;
  --rt-img-edge: #D8CDB6;
  --rt-btn-edge: #3C2C14;
  --rt-btn-on-bg: #3C2C14;
  --rt-btn-on-fg: #FBF8F1;
}
/* 屏幕开始的三色条 */
.rp-wrap.rp-theme-ef-hatch::before {
  content: '';
  position: absolute;
  left: 24px; right: 24px; top: 6px;
  height: 3px;
  background: linear-gradient(90deg, #FF00F0 0, #FF00F0 33.33%, #FFB31F 33.33%, #FFB31F 66.66%, #00FFA2 66.66%, #00FFA2 100%);
  pointer-events: none;
}
/* 眉标 */
.rp-theme-ef-hatch .rp-title-row::before {
  content: '// DAILY RECORD';
  position: absolute;
  left: 0; top: -11px;
  font-family: var(--font-mono);
  font-size: 8px;
  line-height: 1;
  letter-spacing: 2.4px;
  color: #7A6A4E;
  pointer-events: none;
}
.rp-theme-ef-hatch .rp-meta { font-family: var(--font-mono); letter-spacing: 0.06em; }
.rp-theme-ef-hatch .rp-meta .rp-inp { font-variant-numeric: tabular-nums; font-weight: 900; }
.rp-theme-ef-hatch .rp-title { font-weight: 800; letter-spacing: 0.4px; }

.rp-theme-ef-contour {
  position: relative;
  color: #1A1A1A;
  --rt-ink: #1A1A1A;
  --rt-ink-dim: rgba(26, 26, 26, 0.55);
  --rt-title-fg: #1A1A1A;
  --rt-tab-edge: rgba(26, 26, 26, 0.30);
  --rt-tab-fg: #1A1A1A;
  --rt-tab-on-bg: #1A1A1A;
  --rt-tab-on-fg: #FAFAF7;
  --rt-card-bg: #FFFFFF;
  --rt-card-edge: #D6D6D0;
  --rt-head-bg: #1A1A1A;
  --rt-head-fg: #F0F0EA;
  --rt-head-rule: #FFFA00;
  --rt-meta-bg: #1A1A1A;
  --rt-meta-fg: #F0F0EA;
  --rt-meta-edge: #1A1A1A;
  --rt-meta-bar: #FFFA00;
  --rt-inp-bg: #FFFFFF;
  --rt-inp-fg: #1A1A1A;
  --rt-inp-edge: #D6D6D0;
  --rt-radio: #1A1A1A;
  --rt-radio-checked: #1A1A1A;
  --rt-accent: #FFFA00;
  --rt-row-rule: #E2E2DB;
  --rt-row-alt: transparent;
  --rt-img-edge: #D6D6D0;
  --rt-btn-edge: #1A1A1A;
  --rt-btn-on-bg: #1A1A1A;
  --rt-btn-on-fg: #FAFAF7;
}
/* 屏幕开始的三色条 */
.rp-wrap.rp-theme-ef-contour::before {
  content: '';
  position: absolute;
  left: 24px; right: 24px; top: 6px;
  height: 3px;
  background: linear-gradient(90deg, #FF00F0 0, #FF00F0 33.33%, #FFFA00 33.33%, #FFFA00 66.66%, #00FFA2 66.66%, #00FFA2 100%);
  pointer-events: none;
}
/* 眉标 */
.rp-theme-ef-contour .rp-title-row::before {
  content: '// DAILY RECORD';
  position: absolute;
  left: 0; top: -11px;
  font-family: var(--font-mono);
  font-size: 8px;
  line-height: 1;
  letter-spacing: 2.4px;
  color: #5E5E58;
  pointer-events: none;
}
.rp-theme-ef-contour .rp-meta { font-family: var(--font-mono); letter-spacing: 0.06em; }
.rp-theme-ef-contour .rp-meta .rp-inp { font-variant-numeric: tabular-nums; font-weight: 900; }
.rp-theme-ef-contour .rp-title { font-weight: 800; letter-spacing: 0.4px; }

.rp-theme-ef-console {
  position: relative;
  color: #DCE8C8;
  --rt-ink: #DCE8C8;
  --rt-ink-dim: rgba(220, 232, 200, 0.55);
  --rt-title-fg: #DCE8C8;
  --rt-tab-edge: rgba(184, 255, 61, 0.35);
  --rt-tab-fg: #C6D6B0;
  --rt-tab-on-bg: #B8FF3D;
  --rt-tab-on-fg: #12140F;
  --rt-card-bg: #171A12;
  --rt-card-edge: #2E3626;
  --rt-head-bg: #0B0D09;
  --rt-head-fg: #B8FF3D;
  --rt-head-rule: #B8FF3D;
  --rt-meta-bg: #0B0D09;
  --rt-meta-fg: #B8FF3D;
  --rt-meta-edge: #2E3626;
  --rt-meta-bar: #B8FF3D;
  --rt-inp-bg: #1C2016;
  --rt-inp-fg: #DCE8C8;
  --rt-inp-edge: #2E3626;
  --rt-radio: #DCE8C8;
  --rt-radio-checked: #DCE8C8;
  --rt-accent: #B8FF3D;
  --rt-row-rule: #232A1D;
  --rt-row-alt: transparent;
  --rt-img-edge: #2E3626;
  --rt-btn-edge: #DCE8C8;
  --rt-btn-on-bg: #DCE8C8;
  --rt-btn-on-fg: #12140F;
}
/* 屏幕开始的三色条 */
.rp-wrap.rp-theme-ef-console::before {
  content: '';
  position: absolute;
  left: 24px; right: 24px; top: 6px;
  height: 3px;
  background: linear-gradient(90deg, #FF00F0 0, #FF00F0 33.33%, #B8FF3D 33.33%, #B8FF3D 66.66%, #00FFA2 66.66%, #00FFA2 100%);
  pointer-events: none;
}
/* 眉标 */
.rp-theme-ef-console .rp-title-row::before {
  content: '// DAILY RECORD';
  position: absolute;
  left: 0; top: -11px;
  font-family: var(--font-mono);
  font-size: 8px;
  line-height: 1;
  letter-spacing: 2.4px;
  color: #6F7F5A;
  pointer-events: none;
}
.rp-theme-ef-console .rp-meta { font-family: var(--font-mono); letter-spacing: 0.06em; }
.rp-theme-ef-console .rp-meta .rp-inp { font-variant-numeric: tabular-nums; font-weight: 900; }
.rp-theme-ef-console .rp-title { font-weight: 800; letter-spacing: 0.4px; }
.rp-theme-ef-manifest {
  position: relative;
  color: #161616;
  --rt-canvas: #f4f4f2;
  --rt-ink: #161616;
  --rt-ink-dim: rgba(22,22,22,0.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #161616;
  --rt-tab-edge: #161616;
  --rt-tab-fg: #161616;
  --rt-tab-on-bg: #161616;
  --rt-tab-on-fg: #f4f4f2;
  --rt-card-bg: #ffffff;
  --rt-card-edge: #161616;
  --rt-head-bg: #161616;
  --rt-head-fg: #EDEDED;
  --rt-head-rule: #B8FF3D;
  --rt-meta-bg: #e4e4e0;
  --rt-meta-fg: #161616;
  --rt-meta-edge: #161616;
  --rt-meta-bar: #B8FF3D;
  --rt-inp-bg: #ffffff;
  --rt-inp-fg: #161616;
  --rt-inp-edge: #C9C9C4;
  --rt-radio: #161616;
  --rt-radio-checked: #161616;
  --rt-accent: #B8FF3D;
  --rt-row-rule: #E4E4E0;
  --rt-row-alt: transparent;
  --rt-img-edge: #C9C9C4;
  --rt-btn-edge: #161616;
  --rt-btn-on-bg: #161616;
  --rt-btn-on-fg: #EDEDED;
}
.rp-theme-ef-manifest .rp-card-head { position: relative; }
.rp-theme-ef-manifest .rp-card-head::before {
  content: ''; position: absolute; left: 6px; top: calc(50% - 5px);
  width: 3px; height: 10px;
  background: linear-gradient(180deg, #FF00F0 0%, #FF00F0 33%, #B8FF3D 33%, #B8FF3D 66%, #00FFA2 66%, #00FFA2 100%);
  pointer-events: none;
}

/* ── 瑞士 · 田字格：四象限细线 ── */
.rp-theme-swiss-field {
  position: relative;
  color: #111111;
  --rt-canvas: #f2efe9;
  --rt-ink: #111111;
  --rt-ink-dim: rgba(17,17,17,0.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #111111;
  --rt-tab-edge: #111111;
  --rt-tab-fg: #111111;
  --rt-tab-on-bg: #111111;
  --rt-tab-on-fg: #F2EFE9;
  --rt-card-bg: transparent;
  --rt-card-edge: #111111;
  --rt-head-bg: transparent;
  --rt-head-fg: #111111;
  --rt-head-rule: #111111;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #111111;
  --rt-meta-edge: #111111;
  --rt-meta-bar: transparent;
  --rt-inp-bg: transparent;
  --rt-inp-fg: #111111;
  --rt-inp-edge: #111111;
  --rt-radio: #111111;
  --rt-radio-checked: #DA291C;
  --rt-accent: #DA291C;
  --rt-row-rule: rgba(17,17,17,0.16);
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(17,17,17,0.35);
  --rt-btn-edge: #111111;
  --rt-btn-on-bg: #111111;
  --rt-btn-on-fg: #F2EFE9;
}
/* 田字格：不再用穿过卡片的十字线（那会把正文切开），改成「四角十字 + 顶边红点」 */
.rp-wrap.rp-theme-swiss-field .rp-title { font-weight: 700; letter-spacing: -0.02em; }
.rp-wrap.rp-theme-swiss-field .rp-card-head { font-weight: 700; letter-spacing: 0.06em; }
.rp-wrap.rp-theme-swiss-field .rp-task-label { font-weight: 400; }
.rp-theme-swiss-field .rp-card { position: relative; }
/* 右上角小十字：两条 1px 线，落在这个角上，不经过任何文字 */
.rp-theme-swiss-field .rp-card::before {
  content: '';
  position: absolute;
  right: 10px; bottom: 10px;
  width: 11px; height: 11px;
  background:
    linear-gradient(180deg, rgba(17, 17, 17, 0.55) 0, rgba(17, 17, 17, 0.55) 1px, transparent 1px),
    linear-gradient(90deg, rgba(17, 17, 17, 0.55) 0, rgba(17, 17, 17, 0.55) 1px, transparent 1px);
  pointer-events: none;
}
/* 标题行中央的红色「格心」 */
.rp-theme-swiss-field .rp-title-row::after {
  content: '';
  position: absolute;
  left: calc(50% - 5px); bottom: -1px;
  width: 10px; height: 3px;
  background: #DA291C;
  pointer-events: none;
}

/* ── 瑞士 · 分栏：顶部墨线 + 栏间细线 ── */
.rp-theme-swiss-column {
  position: relative;
  color: #111111;
  --rt-canvas: #f2efe9;
  --rt-ink: #111111;
  --rt-ink-dim: rgba(17,17,17,0.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #111111;
  --rt-tab-edge: #111111;
  --rt-tab-fg: #111111;
  --rt-tab-on-bg: #111111;
  --rt-tab-on-fg: #F2EFE9;
  --rt-card-bg: transparent;
  --rt-card-edge: rgba(17,17,17,0.35);
  --rt-head-bg: transparent;
  --rt-head-fg: #111111;
  --rt-head-rule: #111111;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #111111;
  --rt-meta-edge: #111111;
  --rt-meta-bar: transparent;
  --rt-inp-bg: transparent;
  --rt-inp-fg: #111111;
  --rt-inp-edge: #111111;
  --rt-radio: #111111;
  --rt-radio-checked: #DA291C;
  --rt-accent: #DA291C;
  --rt-row-rule: rgba(17,17,17,0.16);
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(17,17,17,0.35);
  --rt-btn-edge: #111111;
  --rt-btn-on-bg: #111111;
  --rt-btn-on-fg: #F2EFE9;
}

/* ══════════════════════════════════════════════════════════════════
   风格派套（De Stijl / 新造型主义）
     粗黑线只能水平 / 垂直，把卡片切成大小不一的矩形；
     只用红 #D0302A / 黄 #EBC226 / 蓝 #1D3F8C + 黑 + 米白 #f4f1ea + 浅灰。
     全部平涂：没有渐变、没有阴影、没有纹理、没有圆角。
     字重只有 400 / 700（用 .rp-wrap. 前缀压过下面的字体基线）。
     不改布局：粗线与色块都走 inset 阴影或绝对定位伪元素。
   ══════════════════════════════════════════════════════════════════ */
/* ── 风格派 · 粗格：四边粗黑框 + 右上红块 + 卡片头粗线 ── */
.rp-theme-st-grid {
  position: relative;
  color: #111111;
  --rt-canvas: #f4f1ea;
  --rt-ink: #111111;
  --rt-ink-dim: rgba(17,17,17,0.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #111111;
  --rt-tab-edge: #111111;
  --rt-tab-fg: #111111;
  --rt-tab-on-bg: #D0302A;
  --rt-tab-on-fg: #f4f1ea;
  --rt-card-bg: transparent;
  --rt-card-edge: #111111;
  --rt-head-bg: transparent;
  --rt-head-fg: #111111;
  --rt-head-rule: #111111;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #111111;
  --rt-meta-edge: #111111;
  --rt-meta-bar: transparent;
  --rt-inp-bg: #f4f1ea;
  --rt-inp-fg: #111111;
  --rt-inp-edge: rgba(17,17,17,0.45);
  --rt-radio: #111111;
  --rt-radio-checked: #D0302A;
  --rt-accent: #D0302A;
  --rt-row-rule: #D8D4CB;
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(17,17,17,0.45);
  --rt-btn-edge: #111111;
  --rt-btn-on-bg: #D0302A;
  --rt-btn-on-fg: #f4f1ea;
}
/* 字重只有 400 / 700（压过下面的字体基线） */
.rp-wrap.rp-theme-st-grid .rp-title { font-weight: 700; letter-spacing: -0.01em; }
.rp-wrap.rp-theme-st-grid .rp-card-head { font-weight: 700; letter-spacing: 0.04em; }
.rp-wrap.rp-theme-st-grid .rp-task-label { font-weight: 400; }
.rp-theme-st-grid .rp-card { box-shadow: inset 0 0 0 3px #111111; }
.rp-theme-st-grid .rp-card-head { box-shadow: inset 0 -4px 0 #111111; }
.rp-theme-st-grid .rp-card { position: relative; }
.rp-theme-st-grid .rp-card::after {
  content: ''; position: absolute; right: 0; top: 0;
  width: 14px; height: 14px; background: #D0302A; pointer-events: none;
}
.rp-theme-st-grid .rp-task-row { box-shadow: inset 0 -1px 0 var(--rt-row-rule); }

/* ── 风格派 · 色块：卡片头左侧黄块 + 右下红块，不套外框 ── */
.rp-theme-st-block {
  position: relative;
  color: #111111;
  --rt-canvas: #f4f1ea;
  --rt-ink: #111111;
  --rt-ink-dim: rgba(17,17,17,0.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #111111;
  --rt-tab-edge: #111111;
  --rt-tab-fg: #111111;
  --rt-tab-on-bg: #D0302A;
  --rt-tab-on-fg: #f4f1ea;
  --rt-card-bg: transparent;
  --rt-card-edge: #111111;
  --rt-head-bg: transparent;
  --rt-head-fg: #111111;
  --rt-head-rule: #111111;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #111111;
  --rt-meta-edge: #111111;
  --rt-meta-bar: transparent;
  --rt-inp-bg: #f4f1ea;
  --rt-inp-fg: #111111;
  --rt-inp-edge: rgba(17,17,17,0.45);
  --rt-radio: #111111;
  --rt-radio-checked: #D0302A;
  --rt-accent: #D0302A;
  --rt-row-rule: #D8D4CB;
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(17,17,17,0.45);
  --rt-btn-edge: #111111;
  --rt-btn-on-bg: #D0302A;
  --rt-btn-on-fg: #f4f1ea;
}
/* 字重只有 400 / 700（压过下面的字体基线） */
.rp-wrap.rp-theme-st-block .rp-title { font-weight: 700; letter-spacing: -0.01em; }
.rp-wrap.rp-theme-st-block .rp-card-head { font-weight: 700; letter-spacing: 0.04em; }
.rp-wrap.rp-theme-st-block .rp-task-label { font-weight: 400; }
.rp-theme-st-block .rp-card { position: relative; box-shadow: inset 0 -3px 0 #111111; }
.rp-theme-st-block .rp-card-head { position: relative; }
.rp-theme-st-block .rp-card-head::before {
  content: ''; position: absolute; left: 0; top: calc(50% - 6px);
  width: 10px; height: 12px; background: #EBC226; pointer-events: none;
}
.rp-theme-st-block .rp-card::after {
  content: ''; position: absolute; right: 0; bottom: 0;
  width: 18px; height: 18px; background: #D0302A; pointer-events: none;
}
.rp-theme-st-block .rp-task-row { border-bottom: 1px solid var(--rt-row-rule); }

/* ── 风格派 · 粗线：上下两条粗黑线 + 左缘蓝条 ── */
.rp-theme-st-rule {
  position: relative;
  color: #111111;
  --rt-canvas: #f4f1ea;
  --rt-ink: #111111;
  --rt-ink-dim: rgba(17,17,17,0.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #111111;
  --rt-tab-edge: #111111;
  --rt-tab-fg: #111111;
  --rt-tab-on-bg: #D0302A;
  --rt-tab-on-fg: #f4f1ea;
  --rt-card-bg: transparent;
  --rt-card-edge: #111111;
  --rt-head-bg: transparent;
  --rt-head-fg: #111111;
  --rt-head-rule: #111111;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #111111;
  --rt-meta-edge: #111111;
  --rt-meta-bar: transparent;
  --rt-inp-bg: #f4f1ea;
  --rt-inp-fg: #111111;
  --rt-inp-edge: rgba(17,17,17,0.45);
  --rt-radio: #111111;
  --rt-radio-checked: #D0302A;
  --rt-accent: #D0302A;
  --rt-row-rule: #D8D4CB;
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(17,17,17,0.45);
  --rt-btn-edge: #111111;
  --rt-btn-on-bg: #D0302A;
  --rt-btn-on-fg: #f4f1ea;
}
/* 字重只有 400 / 700（压过下面的字体基线） */
.rp-wrap.rp-theme-st-rule .rp-title { font-weight: 700; letter-spacing: -0.01em; }
.rp-wrap.rp-theme-st-rule .rp-card-head { font-weight: 700; letter-spacing: 0.04em; }
.rp-wrap.rp-theme-st-rule .rp-task-label { font-weight: 400; }
.rp-theme-st-rule .rp-card { box-shadow: inset 0 3px 0 #111111, inset 0 -3px 0 #111111; }
.rp-theme-st-rule .rp-card-head { box-shadow: inset 5px 0 0 #1D3F8C; }
.rp-theme-st-rule .rp-task-row { box-shadow: inset 0 -1px 0 var(--rt-row-rule); }

/* ── 风格派 · 角块：左上红角 + 右下黄角 + 细黑框 ── */
.rp-theme-st-corner {
  position: relative;
  color: #111111;
  --rt-canvas: #f4f1ea;
  --rt-ink: #111111;
  --rt-ink-dim: rgba(17,17,17,0.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #111111;
  --rt-tab-edge: #111111;
  --rt-tab-fg: #111111;
  --rt-tab-on-bg: #D0302A;
  --rt-tab-on-fg: #f4f1ea;
  --rt-card-bg: transparent;
  --rt-card-edge: #111111;
  --rt-head-bg: transparent;
  --rt-head-fg: #111111;
  --rt-head-rule: #111111;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #111111;
  --rt-meta-edge: #111111;
  --rt-meta-bar: transparent;
  --rt-inp-bg: #f4f1ea;
  --rt-inp-fg: #111111;
  --rt-inp-edge: rgba(17,17,17,0.45);
  --rt-radio: #111111;
  --rt-radio-checked: #D0302A;
  --rt-accent: #D0302A;
  --rt-row-rule: #D8D4CB;
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(17,17,17,0.45);
  --rt-btn-edge: #111111;
  --rt-btn-on-bg: #D0302A;
  --rt-btn-on-fg: #f4f1ea;
}
/* 字重只有 400 / 700（压过下面的字体基线） */
.rp-wrap.rp-theme-st-corner .rp-title { font-weight: 700; letter-spacing: -0.01em; }
.rp-wrap.rp-theme-st-corner .rp-card-head { font-weight: 700; letter-spacing: 0.04em; }
.rp-wrap.rp-theme-st-corner .rp-task-label { font-weight: 400; }
.rp-theme-st-corner .rp-card { position: relative; box-shadow: inset 0 0 0 1px #111111; }
.rp-theme-st-corner .rp-card::before {
  content: ''; position: absolute; left: 0; top: 0;
  width: 10px; height: 10px; background: #D0302A; pointer-events: none;
}
.rp-theme-st-corner .rp-card::after {
  content: ''; position: absolute; right: 0; bottom: 0;
  width: 10px; height: 10px; background: #EBC226; pointer-events: none;
}
.rp-theme-st-corner .rp-task-row { border-bottom: 1px solid var(--rt-row-rule); }

/* ── 风格派 · 横带：卡片头整宽黄带 + 红短线收口 ── */
.rp-theme-st-band {
  position: relative;
  color: #111111;
  --rt-canvas: #f4f1ea;
  --rt-ink: #111111;
  --rt-ink-dim: rgba(17,17,17,0.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #111111;
  --rt-tab-edge: #111111;
  --rt-tab-fg: #111111;
  --rt-tab-on-bg: #D0302A;
  --rt-tab-on-fg: #f4f1ea;
  --rt-card-bg: transparent;
  --rt-card-edge: #111111;
  --rt-head-bg: transparent;
  --rt-head-fg: #111111;
  --rt-head-rule: #111111;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #111111;
  --rt-meta-edge: #111111;
  --rt-meta-bar: transparent;
  --rt-inp-bg: #f4f1ea;
  --rt-inp-fg: #111111;
  --rt-inp-edge: rgba(17,17,17,0.45);
  --rt-radio: #111111;
  --rt-radio-checked: #D0302A;
  --rt-accent: #D0302A;
  --rt-row-rule: #D8D4CB;
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(17,17,17,0.45);
  --rt-btn-edge: #111111;
  --rt-btn-on-bg: #D0302A;
  --rt-btn-on-fg: #f4f1ea;
}
/* 字重只有 400 / 700（压过下面的字体基线） */
.rp-wrap.rp-theme-st-band .rp-title { font-weight: 700; letter-spacing: -0.01em; }
.rp-wrap.rp-theme-st-band .rp-card-head { font-weight: 700; letter-spacing: 0.04em; }
.rp-wrap.rp-theme-st-band .rp-task-label { font-weight: 400; }
.rp-theme-st-band .rp-card-head { background: #EBC226; color: #111111; box-shadow: inset 0 -3px 0 #111111; }
.rp-theme-st-band .rp-card { position: relative; }
.rp-theme-st-band .rp-card::before {
  content: ''; position: absolute; left: 0; bottom: 0;
  width: 34px; height: 3px; background: #D0302A; pointer-events: none;
}
.rp-theme-st-band .rp-task-row { border-bottom: 1px solid var(--rt-row-rule); }

/* ── 风格派 · 竖栏：右侧蓝栏 + 竖粗线 ── */
.rp-theme-st-column {
  position: relative;
  color: #111111;
  --rt-canvas: #f4f1ea;
  --rt-ink: #111111;
  --rt-ink-dim: rgba(17,17,17,0.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #111111;
  --rt-tab-edge: #111111;
  --rt-tab-fg: #111111;
  --rt-tab-on-bg: #D0302A;
  --rt-tab-on-fg: #f4f1ea;
  --rt-card-bg: transparent;
  --rt-card-edge: #111111;
  --rt-head-bg: transparent;
  --rt-head-fg: #111111;
  --rt-head-rule: #111111;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #111111;
  --rt-meta-edge: #111111;
  --rt-meta-bar: transparent;
  --rt-inp-bg: #f4f1ea;
  --rt-inp-fg: #111111;
  --rt-inp-edge: rgba(17,17,17,0.45);
  --rt-radio: #111111;
  --rt-radio-checked: #D0302A;
  --rt-accent: #D0302A;
  --rt-row-rule: #D8D4CB;
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(17,17,17,0.45);
  --rt-btn-edge: #111111;
  --rt-btn-on-bg: #D0302A;
  --rt-btn-on-fg: #f4f1ea;
}
/* 字重只有 400 / 700（压过下面的字体基线） */
.rp-wrap.rp-theme-st-column .rp-title { font-weight: 700; letter-spacing: -0.01em; }
.rp-wrap.rp-theme-st-column .rp-card-head { font-weight: 700; letter-spacing: 0.04em; }
.rp-wrap.rp-theme-st-column .rp-task-label { font-weight: 400; }
.rp-theme-st-column .rp-card { box-shadow: inset -16px 0 0 #1D3F8C, inset -18px 0 0 #111111; }
.rp-theme-st-column .rp-card-head { box-shadow: inset 0 -2px 0 #111111; }
.rp-theme-st-column .rp-task-row { box-shadow: inset 0 -1px 0 var(--rt-row-rule); }

/* ── 风格派 · 方块字母：标题前三色小方块 + 标题下粗线 ── */
.rp-theme-st-letter {
  position: relative;
  color: #111111;
  --rt-canvas: #f4f1ea;
  --rt-ink: #111111;
  --rt-ink-dim: rgba(17,17,17,0.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #111111;
  --rt-tab-edge: #111111;
  --rt-tab-fg: #111111;
  --rt-tab-on-bg: #D0302A;
  --rt-tab-on-fg: #f4f1ea;
  --rt-card-bg: transparent;
  --rt-card-edge: #111111;
  --rt-head-bg: transparent;
  --rt-head-fg: #111111;
  --rt-head-rule: #111111;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #111111;
  --rt-meta-edge: #111111;
  --rt-meta-bar: transparent;
  --rt-inp-bg: #f4f1ea;
  --rt-inp-fg: #111111;
  --rt-inp-edge: rgba(17,17,17,0.45);
  --rt-radio: #111111;
  --rt-radio-checked: #D0302A;
  --rt-accent: #D0302A;
  --rt-row-rule: #D8D4CB;
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(17,17,17,0.45);
  --rt-btn-edge: #111111;
  --rt-btn-on-bg: #D0302A;
  --rt-btn-on-fg: #f4f1ea;
}
/* 字重只有 400 / 700（压过下面的字体基线） */
.rp-wrap.rp-theme-st-letter .rp-title { font-weight: 700; letter-spacing: -0.01em; }
.rp-wrap.rp-theme-st-letter .rp-card-head { font-weight: 700; letter-spacing: 0.04em; }
.rp-wrap.rp-theme-st-letter .rp-task-label { font-weight: 400; }
.rp-theme-st-letter .rp-title-row { position: relative; }
.rp-theme-st-letter .rp-title-row::after {
  content: ''; position: absolute; left: 0; bottom: -4px;
  width: 100%; height: 4px; background: #111111; pointer-events: none;
}
.rp-theme-st-letter .rp-title { position: relative; }
.rp-theme-st-letter .rp-title::before {
  content: ''; position: absolute; right: 0; top: 0.18em;
  width: 8px; height: 8px; background: #1D3F8C;
  box-shadow: -9px 0 0 #EBC226, -18px 0 0 #D0302A;
}
.rp-theme-st-letter .rp-card { box-shadow: inset 0 0 0 1px #111111; }
.rp-theme-st-letter .rp-task-row { border-bottom: 1px solid var(--rt-row-rule); }

/* ── 风格派 · 反白（暗）：黑底米白粗线 + 三色条 ── */
.rp-theme-st-inverse {
  position: relative;
  color: #f4f1ea;
  --rt-canvas: #111111;
  --rt-ink: #f4f1ea;
  --rt-ink-dim: rgba(244,241,234,0.6);
  --rt-title-bg: transparent;
  --rt-title-fg: #f4f1ea;
  --rt-tab-edge: rgba(244,241,234,0.65);
  --rt-tab-fg: #f4f1ea;
  --rt-tab-on-bg: #D0302A;
  --rt-tab-on-fg: #f4f1ea;
  --rt-card-bg: #191919;
  --rt-card-edge: rgba(244,241,234,0.65);
  --rt-head-bg: #0b0b0b;
  --rt-head-fg: #f4f1ea;
  --rt-head-rule: rgba(244,241,234,0.65);
  --rt-meta-bg: #191919;
  --rt-meta-fg: #f4f1ea;
  --rt-meta-edge: rgba(244,241,234,0.65);
  --rt-meta-bar: transparent;
  --rt-inp-bg: #232323;
  --rt-inp-fg: #f4f1ea;
  --rt-inp-edge: rgba(244,241,234,0.35);
  --rt-radio: #f4f1ea;
  --rt-radio-checked: #D0302A;
  --rt-accent: #D0302A;
  --rt-row-rule: rgba(244,241,234,0.18);
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(244,241,234,0.35);
  --rt-btn-edge: rgba(244,241,234,0.65);
  --rt-btn-on-bg: #D0302A;
  --rt-btn-on-fg: #f4f1ea;
}
/* 字重只有 400 / 700（压过下面的字体基线） */
.rp-wrap.rp-theme-st-inverse .rp-title { font-weight: 700; letter-spacing: -0.01em; }
.rp-wrap.rp-theme-st-inverse .rp-card-head { font-weight: 700; letter-spacing: 0.04em; }
.rp-wrap.rp-theme-st-inverse .rp-task-label { font-weight: 400; }
.rp-theme-st-inverse .rp-card { box-shadow: inset 0 0 0 3px #f4f1ea; }
.rp-theme-st-inverse .rp-card-head { box-shadow: inset 0 -4px 0 #f4f1ea; }
.rp-theme-st-inverse .rp-card { position: relative; }
.rp-theme-st-inverse .rp-card::after {
  content: ''; position: absolute; right: 0; top: 0;
  width: 12px; height: 12px; background: #D0302A;
  box-shadow: -12px 0 0 #EBC226, -12px 12px 0 #1D3F8C; pointer-events: none;
}
.rp-theme-st-inverse .rp-task-row { box-shadow: inset 0 -1px 0 var(--rt-row-rule); }

/* ══════════════════════════════════════════════════════════════════
   汇报字体基线：全部主题沿用 P3R 那套排印
     重标题（900 + 负字距）、重卡片头、任务名加粗、数字等宽。
   只改字重 / 字距 / 数字排法，不动字号与行高（导出尺寸不变）。
   ══════════════════════════════════════════════════════════════════ */
.rp-wrap .rp-title { font-weight: 900; }
.rp-wrap .rp-card-head { font-weight: 900; }
.rp-wrap .rp-task-label { font-weight: 700; }
.rp-wrap .rp-inp { font-weight: 800; font-variant-numeric: tabular-nums; }
/* 信息栏里的输入框（托管天数 / 日期）统一到 P3R 的 900 —— classic 没有自己的主题规则，
   这里兜住；各 .rp-theme-* 的同名规则也都已经是 900。 */
.rp-wrap .rp-meta .rp-inp { font-weight: 900; }
.rp-wrap .rp-meta,
.rp-wrap .rp-lines,
.rp-wrap .rp-quick-btn { font-variant-numeric: tabular-nums; }

/* ══════════════════════════════════════════════════════════════════
   瑞士风格 · 国际主义平面设计（Swiss Style）
     只有三种颜色：墨 #161616 / 米白 #F2EFE9 / 强调红 #DA291C；全部平涂。
     字重**只用 400 与 700 两档**（这套风格不做 900）——
     所以下面的规则都带 `.rp-wrap.` 前缀，特异性高过上面的字体基线。
     分区只用 1px 细线；红色只做编号与强调。
     不改布局：没有 padding / margin / 宽高 / 字号，只动颜色、边框、
     字重、小字距与不占布局的伪元素。
   ══════════════════════════════════════════════════════════════════ */

/* ── 瑞士 · 网格版式（米白纸面 + 12 栏细线）── */
.rp-theme-swiss-rule {
  position: relative;
  color: #161616;
  --rt-ink: #161616;
  --rt-ink-dim: rgba(22, 22, 22, 0.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #161616;
  --rt-tab-edge: #161616;
  --rt-tab-fg: #161616;
  --rt-tab-on-bg: #161616;
  --rt-tab-on-fg: #F2EFE9;
  --rt-card-bg: transparent;
  --rt-card-edge: rgba(22, 22, 22, 0.35);
  --rt-head-bg: transparent;
  --rt-head-fg: #161616;
  --rt-head-rule: #161616;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #161616;
  --rt-meta-edge: #161616;
  --rt-meta-bar: transparent;
  --rt-inp-bg: transparent;
  --rt-inp-fg: #161616;
  --rt-inp-edge: #161616;
  --rt-radio: #161616;
  --rt-radio-checked: #DA291C;
  --rt-accent: #DA291C;
  --rt-row-rule: rgba(22, 22, 22, 0.16);
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(22, 22, 22, 0.35);
  --rt-btn-edge: #161616;
  --rt-btn-on-bg: #161616;
  --rt-btn-on-fg: #F2EFE9;
}
/* 标题：粗体 + 紧字距（不改字号）；红色编号 01 绝对定位在标题上方 */
.rp-wrap.rp-theme-swiss-rule .rp-title { font-weight: 700; letter-spacing: -0.02em; }
.rp-theme-swiss-rule .rp-title-row { position: relative; }
.rp-theme-swiss-rule .rp-title-row::before {
  content: '01';
  position: absolute;
  left: 0; top: -9px;
  font-size: 8px;
  line-height: 1;
  letter-spacing: 0.1em;
  color: #DA291C;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}
/* 信息栏：只留一条细线（上下各 1px），不是色块 */
.rp-theme-swiss-rule .rp-meta {
  font-weight: 400;
  letter-spacing: 0.02em;
  box-shadow: inset 0 -1px 0 #161616;
}
.rp-wrap.rp-theme-swiss-rule .rp-meta .rp-inp { font-weight: 700; }
/* 卡片头：粗体 + 极细线收口 + 红色编号 */
.rp-wrap.rp-theme-swiss-rule .rp-card-head {
  font-weight: 700;
  letter-spacing: 0.08em;
  box-shadow: inset 0 -1px 0 #161616;
}
/* 卡片：极淡的 12 栏竖线（0.05 的 1px，压在文字后面也不糊）+ 1px 轮廓 */
.rp-theme-swiss-rule .rp-card {
  background-image: repeating-linear-gradient(90deg,
    rgba(22, 22, 22, 0.05) 0, rgba(22, 22, 22, 0.05) 1px,
    transparent 1px, transparent 8.3333%);
  box-shadow: inset 0 0 0 1px rgba(22, 22, 22, 0.35);
}
.rp-wrap.rp-theme-swiss-rule .rp-task-label { font-weight: 400; letter-spacing: 0.01em; }
.rp-theme-swiss-rule .rp-task-row { box-shadow: inset 0 -1px 0 var(--rt-row-rule); }
.rp-theme-swiss-rule .rp-single-on,
.rp-theme-swiss-rule .rp-radio-box { border-radius: 0; }
.rp-theme-swiss-rule .rp-inp { border-radius: 0; }

/* ── 瑞士 · 索引版式（墨底米白，红色仍是唯一强调）── */
.rp-theme-swiss-index {
  position: relative;
  color: #F2EFE9;
  --rt-ink: #F2EFE9;
  --rt-ink-dim: rgba(242, 239, 233, 0.6);
  /* 暗色主题：缩略图用墨底，一眼看出它要配深色画布 */
  --rt-canvas: #111111;
  --rt-title-bg: transparent;
  --rt-title-fg: #F2EFE9;
  --rt-tab-edge: #F2EFE9;
  --rt-tab-fg: #F2EFE9;
  --rt-tab-on-bg: #F2EFE9;
  --rt-tab-on-fg: #111111;
  --rt-card-bg: transparent;
  --rt-card-edge: rgba(242, 239, 233, 0.4);
  --rt-head-bg: transparent;
  --rt-head-fg: #F2EFE9;
  --rt-head-rule: #F2EFE9;
  --rt-meta-bg: transparent;
  --rt-meta-fg: #F2EFE9;
  --rt-meta-edge: rgba(242, 239, 233, 0.55);
  --rt-meta-bar: transparent;
  --rt-inp-bg: transparent;
  --rt-inp-fg: #F2EFE9;
  --rt-inp-edge: rgba(242, 239, 233, 0.55);
  --rt-radio: #F2EFE9;
  --rt-radio-checked: #DA291C;
  --rt-accent: #DA291C;
  --rt-row-rule: rgba(242, 239, 233, 0.2);
  --rt-row-alt: transparent;
  --rt-img-edge: rgba(242, 239, 233, 0.4);
  --rt-btn-edge: #F2EFE9;
  --rt-btn-on-bg: #F2EFE9;
  --rt-btn-on-fg: #111111;
}
.rp-wrap.rp-theme-swiss-index .rp-title { font-weight: 700; letter-spacing: -0.02em; }
.rp-theme-swiss-index .rp-title-row { position: relative; }
.rp-theme-swiss-index .rp-title-row::before {
  content: '01';
  position: absolute;
  left: 0; top: -9px;
  font-size: 8px;
  line-height: 1;
  letter-spacing: 0.1em;
  color: #DA291C;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}
.rp-theme-swiss-index .rp-meta {
  font-weight: 400;
  letter-spacing: 0.02em;
  box-shadow: inset 0 -1px 0 rgba(242, 239, 233, 0.6);
}
.rp-wrap.rp-theme-swiss-index .rp-meta .rp-inp { font-weight: 700; }
/* 索引版式：卡片头右对齐（索引页的标题都靠右），右下角一枚红色页码块 */
.rp-wrap.rp-theme-swiss-index .rp-card-head {
  font-weight: 700;
  letter-spacing: 0.14em;
  text-align: right;
  box-shadow: inset 0 -1px 0 #F2EFE9;
}
.rp-theme-swiss-index .rp-card { position: relative; }
.rp-theme-swiss-index .rp-card::after {
  content: '';
  position: absolute;
  right: 8px; bottom: 8px;
  width: 10px; height: 10px;
  background: rgba(218, 41, 28, 0.9);
  pointer-events: none;
}
.rp-wrap.rp-theme-swiss-index .rp-task-label { font-weight: 400; letter-spacing: 0.01em; }
.rp-theme-swiss-index .rp-task-row { box-shadow: inset 0 -1px 0 var(--rt-row-rule); }
.rp-theme-swiss-index .rp-single-on,
.rp-theme-swiss-index .rp-radio-box { border-radius: 0; }
.rp-theme-swiss-index .rp-inp { border-radius: 0; }

/* ══════════════════════════════════════════════════════════════════
   可读性与风格强化（保留每族前三套原样）
   暗色主题自己提供完整承载面，因而与任意画布背景组合都可阅读；
   浅色主题用固定中性色承载正文，装饰只落在线条、铭牌和编号上。
   所有规则仍不改变汇报的盒模型与导出尺寸。
   ══════════════════════════════════════════════════════════════════ */

/* 孤星：规格 / 日志 / 制图 / 单证 / 终端 */
.rp-theme-ls-spec .rp-title-row,
.rp-theme-ls-schematic .rp-title-row,
.rp-theme-ls-manifest .rp-title-row { box-shadow: inset 0 -2px 0 #101923, inset 0 -4px 0 #d87938; }
.rp-theme-ls-spec .rp-meta { background: #f7f4ec; box-shadow: inset 5px 0 0 #d87938, inset 0 0 0 1px #101923; }
.rp-theme-ls-spec .rp-card-head { background: #101923; color: #e8e2d3; box-shadow: inset 0 -3px 0 #d87938; }
.rp-theme-ls-log .rp-title-row { background: #101923; color: #e8e2d3; box-shadow: inset 0 -3px 0 #d87938; }
.rp-theme-ls-log .rp-title-row .rp-title,
.rp-theme-ls-log .rp-title-row .rp-author-label { color: #e8e2d3; }
.rp-theme-ls-log .rp-meta { background: #efe9dc; box-shadow: inset 18px 0 0 #101923, inset 22px 0 0 #d87938; }
.rp-theme-ls-log .rp-task-row { background: rgba(255,255,255,0.72); box-shadow: inset 28px 0 0 rgba(16,25,35,0.08), inset 0 -1px 0 rgba(20,27,34,0.2); }
.rp-theme-ls-schematic .rp-card { background: #f8fafb; border-color: #2b6cb0; box-shadow: inset 0 0 0 1px rgba(43,108,176,0.18); }
.rp-theme-ls-schematic .rp-card-head { background: #eaf2f8; color: #102d45; border-bottom-color: #2b6cb0; }
.rp-theme-ls-schematic .rp-task-row { box-shadow: inset 0 -1px 0 rgba(43,108,176,0.24); }
.rp-theme-ls-manifest .rp-meta { background: #eef0eb; box-shadow: inset 5px 0 0 #d87938, inset 0 -1px 0 #161b1f; }
.rp-theme-ls-manifest .rp-card-head { background: #161b1f; color: #f2efe6; letter-spacing: 0.14em; box-shadow: inset 0 -3px 0 #d87938; }
.rp-theme-ls-manifest .rp-task-row { background: rgba(255,255,255,0.76); box-shadow: inset 0 -1px 0 rgba(22,27,31,0.28); }
.rp-theme-ls-terminal { background: #0b121a; box-shadow: inset 0 0 0 2px #26384a; }
.rp-theme-ls-terminal .rp-title-row { background: #101923; box-shadow: inset 0 -2px 0 #d87938; }
.rp-theme-ls-terminal .rp-meta,
.rp-theme-ls-terminal .rp-card { background: #111d29; }
.rp-theme-ls-terminal .rp-card-head { background: #172737; color: #f0eadc; box-shadow: inset 4px 0 0 #d87938; }
.rp-theme-ls-terminal .rp-task-row { background: rgba(255,255,255,0.025); box-shadow: inset 0 -1px 0 rgba(232,226,211,0.18); }
.rp-theme-ls-terminal .rp-inp { background: #0b121a; color: #f0eadc; }
.rp-theme-ls-terminal::after {
  content: 'SYS / ONLINE'; position: absolute; right: 28px; top: 8px;
  color: #d87938; font-family: var(--font-mono); font-size: 8px;
  line-height: 1; letter-spacing: 0.14em; pointer-events: none;
}

/* P3R：夜间数据 —— 青色刻度线 + 等宽数字（刻度是这套主题唯一的装饰） */
.rp-theme-p3r-cut .rp-title-row {
  box-shadow: inset 0 -3px 0 #28b8f2, inset 0 -4px 0 rgba(255, 176, 31, 0.5);
}
.rp-theme-p3r-cut .rp-title { letter-spacing: 0.08em; }
.rp-theme-p3r-cut .rp-title-row .rp-author-label { color: rgba(232, 241, 251, 0.6); }
.rp-theme-p3r-cut .rp-title-row::after {
  content: '';
  position: absolute;
  right: 0; bottom: -8px;
  width: 72px; height: 3px;
  background: repeating-linear-gradient(90deg,
    rgba(40, 184, 242, 0.7) 0, rgba(40, 184, 242, 0.7) 1px,
    transparent 1px, transparent 6px);
  pointer-events: none;
}
.rp-theme-p3r-cut .rp-meta { font-family: var(--font-mono); letter-spacing: 0.04em; }
.rp-theme-p3r-cut .rp-meta .rp-inp { font-weight: 700; font-variant-numeric: tabular-nums; }
.rp-theme-p3r-cut .rp-card-head {
  letter-spacing: 0.14em;
  box-shadow: inset 0 -2px 0 rgba(40, 184, 242, 0.55);
}
.rp-theme-p3r-cut .rp-card-head .rp-reset-sm { border-color: rgba(232, 241, 251, 0.4); }
.rp-theme-p3r-cut .rp-task-label { font-weight: 400; }
.rp-theme-p3r-cut .rp-task-row { font-variant-numeric: tabular-nums; }

/* 终末地：舱单 / 终端 / 巡检 / 批次 / 结算 */
.rp-theme-ef-manifest .rp-title-row { box-shadow: inset 0 -3px 0 #161616, inset 0 -6px 0 #b8ff3d; }
.rp-theme-ef-manifest .rp-meta { background: #161616; color: #ededed; box-shadow: inset 5px 0 0 #b8ff3d; }
.rp-theme-ef-manifest .rp-card { background: #fff; border-color: #161616; }
.rp-theme-ef-manifest .rp-card-head { background: #161616; color: #ededed; letter-spacing: 0.14em; box-shadow: inset 4px 0 0 #b8ff3d; }

/* 瑞士：所有文字落在米白或墨黑实色上，红色只做索引与编号。
   浅色三套共用米白承载面，墨底那套（索引版式）自带深色面 —— 这样同一族里
   深浅两套都能直接配任意画布背景。 */
.rp-theme-swiss-rule,
.rp-theme-swiss-field,
.rp-theme-swiss-column { background: #f2efe9; color: #161616; }
.rp-theme-swiss-index { background: #111111; color: #F2EFE9; }

/* 网格版式：标题左缘红块；卡片带极淡的 12 栏竖线（不压字） */
.rp-theme-swiss-rule .rp-title-row { box-shadow: inset 12px 0 0 #DA291C, inset 0 -1px 0 #161616; }
.rp-theme-swiss-field .rp-title-row { box-shadow: inset 0 -1px 0 #161616; }
.rp-theme-swiss-field .rp-card { background: #f2efe9; box-shadow: inset 0 0 0 1px #161616; }
.rp-theme-swiss-column .rp-title-row { box-shadow: inset 33.333% 0 0 rgba(218,41,28,0.08), inset 0 -1px 0 #161616; }
.rp-theme-swiss-column .rp-card { background: #f2efe9; box-shadow: inset 33.333% 0 0 rgba(22,22,22,0.035), inset 0 0 0 1px #161616; }

/* 索引版式：卡片左缘一条红色索引条 + 编号右对齐（墨底上的索引页） */
.rp-theme-swiss-index .rp-card {
  background: #181818;
  background-image: linear-gradient(90deg, rgba(218,41,28,0.85) 0, rgba(218,41,28,0.85) 5px, transparent 5px);
  box-shadow: inset 0 0 0 1px rgba(242,239,233,0.4);
}

/* 风格派：固定米白承载正文，原色只做大结构，避免压住字段。 */
.rp-theme-st-grid,
.rp-theme-st-block,
.rp-theme-st-rule,
.rp-theme-st-corner,
.rp-theme-st-band,
.rp-theme-st-column,
.rp-theme-st-letter { background: #f4f1ea; color: #111; }
.rp-theme-st-grid .rp-title-row { box-shadow: inset 0 -4px 0 #111, inset 30px 0 0 #d0302a; }
.rp-theme-st-grid .rp-card { background: #f4f1ea; box-shadow: inset 0 0 0 3px #111; }
.rp-theme-st-block .rp-title-row { background: #ebc226; box-shadow: inset 34px 0 0 #d0302a, inset 0 -4px 0 #111; }
.rp-theme-st-block .rp-card { background: #f4f1ea; box-shadow: inset 12px 0 0 #ebc226, inset 0 -3px 0 #111; }
.rp-theme-st-rule .rp-title-row { box-shadow: inset 6px 0 0 #1d3f8c, inset 0 4px 0 #111, inset 0 -4px 0 #111; }
.rp-theme-st-rule .rp-card { background: #f4f1ea; box-shadow: inset 0 3px 0 #111, inset 0 -3px 0 #111; }
.rp-theme-st-corner .rp-title-row { box-shadow: inset 28px 0 0 #d0302a, inset -28px 0 0 #ebc226, inset 0 -2px 0 #111; }
.rp-theme-st-corner .rp-card { background: #f4f1ea; box-shadow: inset 0 0 0 1px #111; }
.rp-theme-st-band .rp-title-row { background: #ebc226; box-shadow: inset 0 -4px 0 #111; }
.rp-theme-st-band .rp-card { background: #f4f1ea; box-shadow: inset 0 -3px 0 #111; }
.rp-theme-st-column .rp-title-row { box-shadow: inset -34px 0 0 #1d3f8c, inset -38px 0 0 #111, inset 0 -2px 0 #111; }
.rp-theme-st-column .rp-card { background: #f4f1ea; box-shadow: inset -16px 0 0 #1d3f8c, inset -19px 0 0 #111; }
.rp-theme-st-letter .rp-title-row { box-shadow: inset 0 -4px 0 #111; }
.rp-theme-st-letter .rp-card { background: #f4f1ea; box-shadow: inset 0 0 0 1px #111; }
.rp-theme-st-inverse { background: #111; color: #f4f1ea; box-shadow: inset 0 0 0 4px #f4f1ea; }
.rp-theme-st-inverse .rp-title-row { background: #111; box-shadow: inset 0 -4px 0 #f4f1ea, inset 32px 0 0 #d0302a; }
.rp-theme-st-inverse .rp-meta,
.rp-theme-st-inverse .rp-card { background: #191919; border-color: #f4f1ea; }
.rp-theme-st-inverse .rp-card-head { background: #111; color: #f4f1ea; box-shadow: inset 4px 0 0 #ebc226; }
.rp-theme-st-inverse .rp-inp { background: #222; color: #f4f1ea; }


/* 自定义皮肤卡：外面套一层相对定位，右上角放删除 */
.rp-skin-cell {
  position: relative;
  display: flex;
  flex-direction: column;
  /* 禁止被父级 flex 拉伸 —— 否则 absolute 的删除按钮以整行为参照，会飘到最右边 */
  align-self: flex-start;
}
.rp-skin-del {
  position: absolute; top: -5px; right: -5px; z-index: 2;
  width: 16px; height: 16px; padding: 0; line-height: 1; cursor: pointer;
  border: 1px solid var(--border-color); border-radius: 50%;
  background: var(--bg-primary); color: var(--text-secondary);
  font-size: 12px; display: flex; align-items: center; justify-content: center;
}
.rp-skin-del:hover { background: #D14343; border-color: #D14343; color: #fff; }

/* 倒计时行：数值右对齐、单位小字 */
.rp-countdown { display: inline-flex; align-items: baseline; gap: 2px; justify-self: start; }
.rp-cd-inp { width: 92px !important; text-align: center; font-variant-numeric: tabular-nums; }
.rp-cd-unit { font-size: 10px; color: var(--text-secondary); }

/* 操作反馈：按钮下方的红字，5 秒后自动消失 */
.rp-notice-row { padding: 2px 0 0; }
.rp-notice {
  display: inline-block;
  font-size: 12px; line-height: 1.4;
  color: #D14343;
}
</style>

