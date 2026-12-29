# 拾音（Tonebook）· 交互式中文乐理学习应用

把乐理，弹给你听。

一个无需登录、使用浏览器本地保存进度的交互式中文乐理学习应用（英文名 **Tonebook**）。包含 11 节原创课程（其中节奏篇 3 节）、56 道即时反馈小练习、6 个交互工具（含节拍器与调音器），以及统一的乐理与节奏数据模型——同一组音会同时呈现在 SVG 钢琴、吉他指板、和弦卡片与五度圈上，同一段节奏会同时变成积木、拍点和声音。课程从音名、节奏、音程与和弦一路走到七和弦、转位与基础调式。

## 快速开始

环境要求：Node.js 20+（当前使用 Node 26 开发验证）。

```bash
npm install
npm run dev        # 启动开发服务器，默认 http://localhost:5173
npm run build      # 类型检查并构建生产版本到 dist/
npm run preview    # 本地预览生产构建
npm test           # 运行 Vitest 测试（158 个用例）
npm run typecheck  # 仅运行 TypeScript 类型检查
npm run tauri dev  # Tauri 2 本地开发预览（可选）
```

Android 客户端（Tauri 2）见下文「Tauri 2 客户端」一节，常用命令：

```bash
npx tauri android build --apk --target aarch64   # 构建 Release APK（arm64-v8a，需要签名配置）
npx tauri android build --apk --debug --target aarch64  # Debug APK（自动使用调试签名，可直接安装）
```

## 已实现的功能

### 底部浮动导航与界面

- 底部固定浮动主导航：**乐理 / 工具 / 我的**，对应书本、工具箱、用户图标；选中项展开为深色胶囊（图标 + 文字），未选中仅显示图标；磨砂透明玻璃胶囊样式（`backdrop-filter: blur(26px) saturate(180%)` + 半透明暖纸渐变 + 玻璃高光描边），适配安全区且始终浮动在页面内容之上。生产构建关闭 CSS 压缩以保留标准 `backdrop-filter`（默认压缩会只输出 `-webkit-` 前缀导致 Chromium 不显示磨砂）。
- 界面小字说明已清理：移除各页脚注、操作提示、空状态解释、统计卡片说明等冗余文案，仅保留数据、状态、标签与必要报错。
- 乐理页（`/` 与课程页）为学习路径；工具页（`/tools` 与各工具）为工具箱；我的页（`/me`）汇总课程进度、错题本、听音统计与进度备份 / 恢复。
- 进入具体工具页（`/tools/:toolId`）后，底部导航自动切换为六个工具的图标导航：**钢琴 / 指板 / 和弦 / 五度圈 / 听音 / 节拍器**（当前工具展开深色标签）；工具页顶部旧的横向标签栏已移除，保留左上角返回「工具箱」/ 返回课程。指板使用独立的指板网格图标（而非吉他图标）。
- 已移除顶部旧站点栏（品牌 / 进度条）与页脚，页面主体直接从内容开始，导航统一由底部浮动导航承担。
- 学习路径页已移除「六件随手可用的小乐器」工具箱快捷模块，让页面聚焦学习路径；工具箱页已移除原底部三栏说明卡片。

### 学习路径（11 节原创课程 / 5 个模块）

| 模块 | 课程 | 核心内容 |
| --- | --- | --- |
| 准备篇 | 01 音名与钢琴键盘 | 七个字母音名、唱名、黑键分组、中央 C、八度循环 |
| 准备篇 | 02 半音、全音与吉他指板 | 半音与全音、E–F / B–C 自然半音、标准调弦 E A D G B E |
| 节奏篇 | 03 拍子、速度与音符时值 | 拍与节奏、BPM、全 / 二分 / 四分 / 八分 / 十六分音符、附点、休止符 |
| 节奏篇 | 04 拍号、小节与强弱拍 | 小节线、2/4 / 3/4 / 4/4 / 6/8、强弱与次强拍、听辨拍号 |
| 节奏篇 | 05 节奏型、附点与切分 | 四分与八分交替、附点节奏、切分音、三连音、听辨节奏型 |
| 旋律篇 | 06 音程 | 半音数与度数、大二度、小三度、大三度、纯四度、纯五度、纯八度 |
| 旋律篇 | 07 大调、小调与级数 | 全全半公式、1–7 级与级数名称、关系大小调、和声小调与 V 级大三和弦、D 大调 |
| 和弦篇 | 08 三和弦 | 根音 + 三度音 + 五度音、大小三和弦、C / G / Am / F |
| 和弦篇 | 09 和弦进行 | C 大调七个调内三和弦、I–V–vi–IV、I–IV–V–I、vi–IV–I–V、小调 i–VI–III–VII 与 V–i、移调 |
| 进阶篇 | 10 五度圈 | 顺逆时针关系、调号与升降号顺序、等音调、关系小调、邻居调 |
| 进阶篇 | 11 七和弦、转位和基础调式 | maj7 / 7 / m7 / m7♭5、根音与低音、四种低音位置、七种教会调式（进阶尝鲜） |

每节课都按固定流程呈现：

1. **先理解**：MDX 编写的原创讲解（标题、列表、表格、提示框）。
2. **看动画，听一听**：按步骤播放的原创 SVG 动画 + “听一听”音频示例（带当前播放组提示；节奏课直接播放点击声与节奏音符）。
3. **动手试试**：可点击的钢琴、吉他指板、五度圈或节奏积木 / 拍号 / 节奏型面板，全部共享同一套数据模型。
4. **小练习**：单项选择、钢琴点键和「听一听」听辨题（`listen`）；每题作答后立即显示对错、正确答案与具体解析；答对 60% 通过并标记完成（课程不设顺序锁定，任意课时都可直接进入）；结束后逐题回顾。
5. **课后任务**：可勾选完成的动手练习。

#### 节奏篇（模块 02）

- **第 3 课 · 拍子、速度与音符时值**：BPM 滑块 + 音符时值搭建台，把全 / 二分 / 附点四分 / 四分 / 八分 / 十六分音符与休止符放进 4/4 拍的小节，凑满 4 拍后播放；含 1 道听辨题。
- **第 4 课 · 拍号、小节与强弱拍**：拍号实验室，切换 2/4、3/4、4/4、6/8，查看每一拍的强弱（强 / 弱 / 次强）与 6/8 的两大拍分组，听两小节带重音的点击声；含 2 道听辨题。
- **第 5 课 · 节奏型、附点与切分**：节奏型练习场，含均匀四分、四分与八分、附点、切分音、三连音五种节奏型，支持含预备拍的播放与跟拍按钮；含 2 道听辨题。
- **音频**：`src/audio/rhythm.ts` 使用 lookahead 调度器（25ms 轮询、提前约 0.2s 用 `AudioContext.currentTime` 排程），`audioEngine.playClick` 合成强 / 次强 / 弱三种点击音；`playAudioExample` 的 `rhythm` 组复用同一套排程。
- **课程安排**：节奏篇 3 课使用新 ID `lesson-9` / `lesson-10` / `lesson-11`，排在准备篇之后；旧的 `lesson-3` 保留原 ID，老用户已完成的课程与进度不受影响。当前版本课程全部直接开放，不按前置锁定。
- 独立工具箱里的「节拍器」已作为第 6 个工具落地（Web 版先上线，后续再打包进客户端）：见下文「工具箱」中的节拍器说明。

#### 和声小调衔接

- **第 7 课 · 和声小调**：在自然小调之后补一小段“把小调第 7 级升高半音”，说明它如何把 v 级小三和弦变成 V 级大三和弦（A 小调：Em → E，V → i），并新增 1 道选择题与对应试听（A 和声小调、E → Am）。
- **第 9 课 · 小调里的级数进行**：补一段自然小调 `i–VI–III–VII`（A 小调 Am–F–C–G）与和声小调 `V–i`（E–Am）的对比，不引入新的练习题型。

### 工具箱（6 个独立工具）

- **虚拟钢琴** `/tools/piano`：C3–C6 SVG 钢琴，支持鼠标点击、电脑键盘（`A W S E D F T G Y H U J K`，`Z / X` 切换八度）、文字模式切换，显示最近弹奏的音名、唱名与频率；从课程跳转时会保留和弦 / 音阶高亮。
- **吉他指板** `/tools/fretboard`：标准调弦 0–12 品；支持音阶（12 种）、和弦（8 种性质）、单音三种模式；圆点可切换“音名 / 音级（角色）”；点击任意弦品发声并显示弦号、品位、音名与角色。
- **和弦探索器** `/tools/chords`：12 个根音、8 种三 / 七和弦性质、最多 4 种低音位置（转位）；钢琴与指板同步显示；URL 查询参数与工具设置都会保留当前和弦。
- **五度圈** `/tools/circle`：可点击的 SVG 圆盘，支持方向键旋转；切换大调 / 关系小调、F♯ / G♭ 等音调；同步更新调号、相邻调、音阶与七个调内三和弦，并可播放音阶与 I–IV–V–I。
- **音程与听音练习** `/tools/ear-training`：包含“音程对照”（与第 6 课相同的音程探索器）与“听音练习”。听音练习支持**混合练习 / 单音 / 音程 / 和弦**四种模式：单音从 C 大调七个白键音中出题并带 C4 参考音；音程随机先后 / 同时播放两个音；和弦考大三、小三、减三、增三、大七、小七、属七、半减七 8 种性质。题目与选项都从洗牌牌堆抽取，同轮不重复、跨轮不连出，选项顺序与正确答案位置每道题都会变化；混合模式随机抽题型，不按固定顺序轮换。记录连对、最佳连对、正确率，错题写入错题本，可重置统计。
- **节拍器** `/tools/metronome`：移植自 `metronome_app`，界面按拾音风格重做。BPM 10–300 圆盘（拖动圆环、± 长按连调、方向键、Tap Tempo、跟歌对齐）、拍号（2/4、3/4、4/4、5/4、6/8 快捷与 1–16 拍 × 1/2/4/8/16/32 自定义）、每拍强弱（重音 / 次强 / 弱拍 / 休止，点击循环）、每拍节奏型（10 种，点格子下方音符或长按拍子选择）与全局细分（11 种：四分、八分、十六分、三连音、十六分三连音、前八后十六、前十六后八、附点八分+十六分、十六分+附点八分、十六+八+十六、摇摆八分）、8 种 Web Audio 合成音色（清脆 / 木质 / 机械 / 电子 + 底鼓 / 军鼓 / 踩镲 / 叮叮镲四种架子鼓音色，无音频文件；重拍 / 次强 / 常规三档各自选择音色）、重拍振动（支持的设备生效）、定时停止、方案保存 / 载入（同名覆盖，最多 20 个）。另带**调音器**页签：麦克风 + YIN 基频检测，显示音名、频率与音分偏差，切走页签自动释放麦克风（需要 https 或 localhost）。
  - 播放时尽量用 Screen Wake Lock 保持屏幕常亮；浏览器标签页切到后台时自动暂停（Web 端说明见下）。“跟歌对齐”用最后一次点按作为相位锚点，下一次开始播放时第一拍会接在按当前 BPM 推算出的下一拍上（2 秒内有效），播放中速度、拍号、强弱、节奏型与音色都可实时修改。
  - 节拍器与调音器设置、预设保存在 `progress.toolSettings.metronome`，随进度备份 / 导入一起迁移；课程暂不与节拍器联动。

### 联动、进度与记录

- **课程 ↔ 工具联动**：交互区里的“在…中打开”会把当前和弦、音阶、单音、调或标签页编码进 URL；从课程打开工具时保存滚动位置，点击“返回第 N 课”会**立即**回到离开时的位置，交互区选择通过 `sessionStorage` 保留。
- **学习进度**：课程访问、最好成绩、尝试次数、课后任务勾选、错题本、听音统计与工具设置均保存在 `localStorage`（键 `tonebook:progress:v1`；旧键 `yueli-shoutie:progress:v1` 会在首次读取时自动迁移）；损坏的数据会被安全回退为空进度。
- **课程开放与进度**：所有课程默认开放，不设顺序锁定，任意课时都可直接进入；小练习 60% 通过线仍用于标记完成与记录成绩；乐理首页显示总体进度、建议下一课与各课状态；「我的」页汇总课程进度、错题本与听音统计。
- **我的页学习记录**：展示最近错题（题干、你的答案、正确答案、解析）与听音练习统计，可清空错题本。
- **进度备份与恢复**：「我的」页「备份与恢复学习进度」可以把学习进度、错题本、听音统计和工具设置（含节拍器设置与预设）导出为 JSON（生成备份 / 复制到剪贴板 / 下载 `tonebook-progress.json`），在另一台设备粘贴后「导入并覆盖当前进度」即可恢复；无效内容会给出具体错误且不会覆盖现有进度。手机端 WebView 里推荐用「复制」保存文本。
- **节拍器的 Web 端边界**：浏览器标签页切到后台或锁屏时播放会自动暂停（界面有提示），避免定时器被节流后节拍错乱；Screen Wake Lock 在支持的浏览器 / HTTPS 下用于播放时保持屏幕常亮；麦克风调音需要 https 或 localhost（本机调试可用 `http://localhost:5173`，手机通过局域网 http 访问时调音器会提示不可用）。后续打包 Android 客户端时再评估原生前台服务实现后台播放。

### Tauri 2 客户端（Android 优先）

- Android 与前端共用同一套前端与 `src-tauri/` 配置：`productName` 为「拾音」、`identifier` 为 `com.tonebook.app`、版本 `1.0.0`。
- Android 工程位于 `src-tauri/gen/android`：包名 `com.tonebook.app`、应用名「拾音」、`minSdk 24`、`compileSdk / targetSdk 37`、Kotlin 2.2.10、AGP 9.5.2、Gradle 9.9.2；图标由 `public/favicon.svg` 通过 `npx tauri icon public/favicon.svg` 生成。
- **移动端适配（安全区）**：实测 Android WebView（Chrome 133）中 CSS `env(safe-area-inset-*)` 恒为 0，因此由原生层处理——`MainActivity.kt` 在 `enableEdgeToEdge()` 后用 `ViewCompat.setOnApplyWindowInsetsListener` 给内容区域加系统栏 / 刘海 / 输入法内边距，并把背景设为 `#F7F2E8`、状态栏与导航栏图标设为深色（浅色主题，`values/themes.xml` 与 `values-night/themes.xml` 统一为 `Theme.Material3.Light.NoActionBar`）。CSS 的 `viewport-fit=cover` 与 `env(safe-area-inset-*)` 仍保留，用于普通浏览器 / iOS 作为回退。
- **Android 返回键**：由 Tauri / Wry 的 `WryActivity` 处理——应用内有历史记录时返回上一页，回到首页后再按才退出（已在模拟器验证）。
- **Android 签名**：当前本机发布 keystore 位于 `C:\Users\uviJ\.tonebook\keystore\tonebook-upload.jks`（alias `tonebook`，旧机路径 `C:\Users\MrJoe\.tonebook\keystore` 不在本机），`src-tauri/gen/android/keystore.properties`（被 `.gitignore` 忽略）指向它；**请备份整个 `.tonebook\keystore` 文件夹，丢失后将无法覆盖升级已安装的 App**。`app/build.gradle.kts` 会读取 `keystore.properties` 为 release 构建签名（文件不存在时自动跳过签名配置，不影响他人构建 debug 包）。
- 历史 M1.5 测试包（`m1.5` / `m1.5.1` / `m1.5.2` 与旧版 APK）已归档到 `release/archive/`，记录见 `docs/archive/M1.5-节拍器与修复记录.md`。
- **正式版 v1.0.0 发布产物（2026-12-27，本地 `release/`，不入库）**：
  - `release/Tonebook-1.0.0-arm64.apk`（Android arm64-v8a Release 最小包，V2 签名；**2026-12-29 重新构建**：3,433,067 bytes ≈ 3.27 MiB；versionName `1.0.0` / versionCode `1000000`；证书 `CN=Tonebook`（新本机 keystore）；SHA-256 `CB3D5399333500CAED596D1AFAB64FAEFFEA090C8BA542B5D2D8CC0CE1B0E613`。2026-12-27 旧签名的 11,630,935 bytes 版本已被替换，旧签名证书无法覆盖安装，需先卸载旧版）。
  - `release/Tonebook-1.0.0-windows-x64-setup.exe`（Windows x64 NSIS 安装包；2,216,483 bytes ≈ 2.11 MB；SHA-256 `930828CDF59FDCA66390D637730BA74D1333AE9FB212D1D42CEEC4BAFA885A2C`）。
  - `release/Tonebook-1.0.0-windows-x64-portable.exe`（Windows x64 免安装可执行文件；8,868,864 bytes ≈ 8.46 MB；SHA-256 `0F8D2261E49D9A32F241B9C8271441BA38AAFA0F35F7C01B21EE43A60A05CB22`）。
  - 历史测试 APK 已移入 `release/archive/`；完整说明见 [docs/发布说明-v1.0.md](docs/发布说明-v1.0.md)。
- **验证情况**：在 `AOSP_API36`（Android 16 / API 36，x86_64）模拟器上安装 debug 包验证了离线冷启动、首页与课程页渲染、安全区避让、状态栏与手势条、应用内返回键、节奏篇三课交互与播放 / 停止、听辨题播放、进度导出面板；M1.5 测试包已由用户实机手动测试并修复反馈问题（跨课串扰、按下即响 / 长按不重复、节拍器时钟与音色尾音、BPM 上限 300、11 种全局细分）；正式版 APK 已重新构建并通过 `apksigner verify` / `aapt2 dump badging` 校验，Windows NSIS EXE 已通过 `npx tauri build --bundles nsis` 构建。
- **已修复的手动测试问题（2026-12-27）**：
  - 课程小练习跨课状态串扰：`LessonPage` 为 `Quiz` / `LessonInteractive` / `LessonAnimation` 加 `key={lesson.id}`，SPA 切课不残留上一课答题 / 结果页状态。
  - 乐器触发延迟：钢琴 / 指板及课程内复用组件改为 `pointerdown` 立即发声（吞掉随后的 click 防止双触发，长按超过 1 秒后抬起也不重复响；保留键盘 / 读屏 click 兜底），其它点按发声控件统一用 `PressButton`，首次手势预热 AudioContext。
  - 节拍器听感不稳：`MetronomePlayer` 全部改用 `audioEngine.currentTime()` 音频时钟域，同拍细分一次算好绝对起播时刻，`playMetronomeClick` 直接按绝对 `at` 起播；8 种音色尾音统一限制到 0.1s 并静态归一化响度。
  - 详细修复记录、测试与 APK 历史见 `docs/archive/M1.5-节拍器与修复记录.md` 与 `docs/archive/方案-v2-开发记录至v1.0.md`。
- **构建环境（本机已补齐）**：Rust 1.101.0 stable（`~/.cargo/bin`，含 `aarch64-linux-android`、`armv7-linux-androideabi`、`i686-linux-android`、`x86_64-linux-android` 与 Windows MSVC 5 个 target）；`ANDROID_HOME=D:\AndroidSDK`、`ANDROID_SDK_ROOT=D:\AndroidSDK`、`NDK_HOME=D:\AndroidSDK\ndk\28.2.13676358`（已安装 `platforms;android-37.0`、`build-tools;37.0.0` 及 33–36 旧版本）；`JAVA_HOME=D:\SDK\Microsoft\jdk-17.0.18.8-hotspot`；VS 2022 Community（MSVC 14.44 + Windows SDK 26100）与 WebView2；`src-tauri/gen/android/local.properties`（已 gitignore）指向 SDK / NDK。
- **镜像与缓存**：Cargo crates 走 rsproxy sparse 镜像（`~/.cargo/config.toml`），`RUSTUP_DIST_SERVER=https://rsproxy.cn`、`RUSTUP_UPDATE_ROOT=https://rsproxy.cn/rustup` 已写入用户环境变量；Gradle 9.9.2 官方源在当前网络下 10 秒超时，已用腾讯镜像 `https://mirrors.cloud.tencent.com/gradle/gradle-9.9.2-bin.zip` 预填充 wrapper 缓存（`~/.gradle/wrapper/dists/gradle-9.9.2-bin/`），不修改仓库里的 wrapper 地址；Tauri Windows NSIS 工具（NSIS 3.13 与 `nsis_tauri_utils`）已缓存到 `%LOCALAPPDATA%\tauri`；`~/.gradle/gradle.properties` 设置 `kotlin.incremental=false`，规避 Cargo 源码在 C 盘、工程在 D 盘时 Kotlin 增量缓存跨盘根路径报错。
- **本机打包验证（2026-12-29）**：`npx tauri build --bundles nsis` 成功生成 `src-tauri/target/release/bundle/nsis/拾音_1.0.0_x64-setup.exe`（2,222,469 bytes，SHA-256 `BDA5EF9FACFFAAB24C7BA6E3DD93AA8FDE815BF36D5D0C4EF7B81AF9E5A838C4`）；`npx tauri android build --apk --target aarch64` 成功生成 Release APK `release/Tonebook-1.0.0-arm64.apk`（3,433,067 bytes ≈ 3.27 MiB，仅 `arm64-v8a`，V2 发布签名 `CN=Tonebook`，非 debuggable，`apksigner verify` / `zipalign -c 4` / `aapt dump badging` 均通过，`package=com.tonebook.app`、`compileSdk/targetSdk=37`、`minSdk=24`）；Debug 包（`src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`）因未优化且带调试符号约 136 MB，仅用于本地调试，不用于分发。
- **当前签名状态**：旧发布 keystore（`C:\Users\MrJoe\.tonebook\keystore`）不在本机，已在本机生成新的发布签名 `C:\Users\uviJ\.tonebook\keystore\tonebook-upload.jks`（alias `tonebook`，密码与备份说明见同目录 `README.txt` 及 `src-tauri/gen/android/keystore.properties`，均不入库）；因为换了签名证书，覆盖安装旧版正式包前需要先卸载旧版。该 keystore 请务必备份，丢失后无法覆盖升级。
- **Release 瘦身**：`src-tauri/Cargo.toml` 的 `[profile.release]` 启用 `opt-level = "z"`、`lto = true`、`codegen-units = 1`、`panic = "abort"`、`strip = true`（Android release `libtonebook_lib.so` 由 debug 的 129,004,024 bytes 降到 4,096,624 bytes）；Android 只打 `arm64-v8a` 单 ABI，Gradle release 启用 `optimization.enable = true`（R8 / 资源压缩）与 `jniLibs.useLegacyPackaging = true`（`.so` 压缩进 APK，4.10 MB → 1.85 MB，安装时由系统解压），最终 Release APK 仅 3.27 MiB；发布命令为 `npx tauri android build --apk --target aarch64`。

### 可访问性与交互细节

- 钢琴、吉他指板、五度圈都实现了 roving tabindex：`Tab` 进入后可聚焦一个键 / 位置 / 调，再用方向键移动，`Enter` / 空格触发。
- 所有按钮与表单控件保留可见的 `:focus-visible` 焦点样式；页面提供“跳到主要内容”链接。
- 动画与自动轮播尊重 `prefers-reduced-motion`；音频示例与练习反馈使用 `aria-live` 区域。
- 响应式重点适配桌面与平板横屏（1440 / 1024），并保证 768 与 390 宽度下无页面横向溢出；钢琴按比例缩放，指板在窄屏使用内部横向滚动并显示提示，音名保持清晰。
- 颜色不是唯一信息载体：琴键、圆点、和弦卡片都同时带文字、音级或角色标签。

## 统一音乐数据模型与配色

`src/music/` 是唯一的乐理计算层，所有界面只消费它的结果：

- `pitch.ts`：音名拼写、唱名、MIDI、频率、等音处理。
- `roles.ts`：`DegreeRole`（根音 / 三度 / 五度 / 七度 / 扩展音 / 非和弦音）、固定配色与 `NoteRole`。
- `intervals.ts`：音程名称、半音数、按“音程家族”分类的颜色。
- `chords.ts` / `scales.ts` / `diatonic.ts` / `circle.ts` / `fretboard.ts`：基于 `tonal` 计算和弦、转位、音阶、调式、调内三和弦、五度圈与指板位置。
- `model.ts`：`HarmonySelection` 把“一组音”统一描述为：根音、名称与符号、`NoteRole[]`、低音 / 转位信息、排列（含八度与 MIDI）、公式与说明。钢琴、指板、和弦卡片、五度圈与播放序列都从同一个 `HarmonySelection` 派生。
- `rhythm.ts`：节奏数据层——音符时值（全 / 二分 / 四分 / 八分 / 十六分 / 附点 / 三连音 / 休止符）、拍号（2/4、3/4、4/4、6/8）与强弱规律、小节布局与时值校验、BPM ↔ 毫秒换算、五种常见节奏型。节奏积木沿用上面的角色色板区分时值，休止符用灰色虚线样式。

固定角色配色（定义于 `src/music/roles.ts`，钢琴、指板、图例与五度圈共用）：

| 角色 | 颜色 | 浅色底 |
| --- | --- | --- |
| 根音 root | `#C2410C` | `#FFE4D1` |
| 三度 third | `#BE185D` | `#FFE0EB` |
| 五度 fifth | `#1D5FBF` | `#DCE9FF` |
| 七度 seventh | `#5B36C4` | `#E9E2FF` |
| 扩展音 extension | `#0A7E63` | `#D6F3EA` |
| 非和弦音 nonChord | `#7A6F63` | `#ECE5DA` |

## 目录结构

仓库顶层：`src/`（前端、课程内容与测试）、`src-tauri/`（Tauri 2 Android 工程）、`docs/`（方案与归档）、`release/`（本地 APK 产物，已被 `.gitignore` 忽略，不入库）。本地目录名不影响 git、构建与打包（详见 [v2 方案](docs/方案-v2.md)）。

```text
src/
  App.tsx                 路由（HashRouter）与滚动管理
  main.tsx                入口、字体与全局样式
  content/
    lessons/*.mdx         11 节课程的原创正文与 meta 数据（01–02 准备篇、03–05 节奏篇、06–07 旋律篇、
                          08–09 和弦篇、10–11 进阶篇；课程 id 保持 lesson-1…lesson-8、
                          lesson-9…lesson-11）
    index.ts              课程注册、模块分组、前后课与课程顺序
    types.ts              课程 / 题目（choice / piano / listen）/ 动画 / 交互类型
    tools.ts, progressions.ts
  music/                  统一乐理引擎（含 __tests__/music.test.ts），rhythm.ts 为节奏数据层，
                          metronome.ts 为节拍器 / Tap Tempo / 预设数据层（各有对应测试）
  audio/
    engine.ts             Web Audio API 合成引擎（钢琴 / 吉他音色 + 节拍器点击音，无采样文件）
    playExample.ts        按组排程播放课程音频示例（支持乐音组与节奏组）
    rhythm.ts             playRhythm：lookahead 调度器，支持 BPM、拍号、预备拍、循环与每拍回调
    metronome.ts          连续节拍器播放器：lookahead 调度、实时更新、遍及每拍节奏型、跟歌对齐相位锚点
    tuner.ts              调音器：YIN 基频检测（纯函数）与麦克风采集会话
  progress/
    store.ts              localStorage 持久化（订阅式外部 store，含旧键一次性迁移）
    logic.ts              完成状态（所有课程默认开放，不锁定）
    useProgress.ts, useToolSetting.ts
  components/
    Piano.tsx, Fretboard.tsx, CircleWheel.tsx, HarmonyBoard.tsx
    NoteGlyph.tsx         SVG 音符 / 休止符图形与时值配色
    LessonAnimation.tsx   11 种步骤化 SVG 动画（含 rhythmValues / timeSignature / rhythmPatterns）
    LessonInteractive.tsx 按课程数据分发到 11 个交互组件
    Quiz.tsx, ListenButton.tsx, RhythmListenButton.tsx, PressButton.tsx, RoleLegend.tsx, Layout.tsx, BottomNav.tsx, Icon.tsx, ToolCard.tsx
    interactive/          NoteFinder, SemitoneLab, RhythmBarBuilder, MeterLab, RhythmPatternLab,
                          IntervalBuilder, ScaleExplorer, TriadBuilder, ProgressionPlayer,
                          CircleExplorer, AdvancedLab
    tools/                PianoTool, FretboardTool, ChordExplorerTool, EarTrainer, EarTrainingTool,
                          MetronomeTool, MetronomeDial, MetronomePanes, MetronomeTuner, MetronomeGlyph
  pages/                  HomePage, LessonPage, MePage, ToolsHubPage, ToolPage, NotFoundPage
  styles/                 tokens / layout / lesson / instruments / interactive / tools / rhythm /
                          metronome / responsive
  lib/                    hooks（标题、减少动态效果、session 状态、步骤轮播等）、联动参数与 press（pointerdown 立即响应 / click 去重）
  test/setup.ts           Vitest + Testing Library 配置
```

## 测试

`npm test` 运行 158 个自动化用例，覆盖[初版方案](docs/archive/初版方案.md)与 [v2 方案](docs/方案-v2.md)中的验收点：

- **乐理计算**（`src/music/__tests__/music.test.ts`）
  - C 大三和弦 = C–E–G；A 小三和弦 = A–C–E；角色与音程标签正确。
  - 大三度 / 小三度半音数（tonal 与本站音程表一致）。
  - 五度圈顺逆时针邻居调、调号数量与顺序、F♯ / G♭ 等音调。
  - 转位后的根音、低音与实际排列（MIDI）区分；根音与构成音不变。
  - 音阶公式、调内三和弦、调式特征音、指板位置与标准调弦。
- **节奏计算**（`src/music/__tests__/rhythm.test.ts`）
  - 常用音符时值（4 / 2 / 1 / ½ / ¼ 拍、附点四分 1½ 拍、三连音 ⅓ 拍）与休止符。
  - BPM 换算：60 BPM 每拍 1 秒、120 BPM 每拍 0.5 秒、4/4 与 6/8 的小节时长。
  - 2/4、3/4、4/4、6/8 的强弱规律、6/8 的 3+3 两大拍分组。
  - 小节布局、`barStatus` 校验（填满 / 不足 / 超出）、`canAppend`、拍点定位。
  - 五种节奏型全部正好填满 4/4 拍的一小节。
- **听音出题**（`src/music/__tests__/earTraining.test.ts`）
  - 单音 7 个白键、音程 6 个常用音程、和弦 8 种性质均按洗牌牌堆出题：每轮全覆盖、不连续重复，选项顺序与正确位置随机。
  - 混合模式每三个题型各出现一次，但排列不固定；根音、和弦拼写与解析、错题题干完整。
- **进度存储**（`src/progress/__tests__/store.test.ts`）
  - 60% 通过线、所有课程默认开放（无锁定链）、最好成绩、任务勾选、错题去重与上限、听音统计、工具设置。
  - 重新加载模块模拟刷新后进度仍在；旧存储键 `yueli-shoutie:progress:v1` 自动迁移；损坏的 localStorage 数据不会导致崩溃。
  - 导出 JSON 并导入到清空后的进度里可完整恢复；无效 JSON、缺字段、脏数据分别给出错误或安全清洗，不会误覆盖现有进度；我的页备份面板可生成、粘贴导入并提示错误。
- **节拍器数据层**（`src/music/__tests__/metronome.test.ts`）
  - BPM 10–300 取整与速度术语阈值；每拍秒数换算。
  - Tap Tempo：预备 / 采集 / 锁定、异常间隔剔除、快速变速、超时重置与滑动窗口。
  - 每拍强弱循环（弱 → 次强 → 重音 → 休止）；常用拍号默认强弱与改拍数时的保留 / 补齐。
  - 十一种全局细分（含十六分三连音、短长附点、十六+八+十六、摇摆八分）、十种每拍节奏型的发声格子；四分音符拍跟随全局细分。
  - 八种合成音色（四种点击 + 底鼓 / 军鼓 / 踩镲 / 叮叮镲）；旧设置缺少「次强音色」时沿用常规音色。
  - 设置清洗（脏数据回退）、预设保存 / 同名覆盖 / 上限 20 个 / 删除、摘要（次强与常规不同时单独列出）与倒计时格式化。
- **节拍器调度与调音器**（`src/audio/__tests__/metronome.test.ts`、`src/audio/__tests__/engine.test.ts`、`src/audio/__tests__/tuner.test.ts`）
  - 120 BPM lookahead 排程（0.08s 提前量、每 0.5s 一拍），重音 / 次强 / 弱拍音色与力度，界面拍点回调与小节计数。
  - 重拍、次强、常规拍分别使用各自选择的音色（8 种合成音色均可分配）与 1 / 0.82 / 0.64 力度。
  - 休止拍整拍静音；每拍八分、三连音、十六分与全局三连音细分的电子轻拍。
  - 播放中实时更新速度与强弱拍；停止后清理排程与视觉定时器。
  - 跟歌对齐：以最后点按为锚点推算首拍、2 秒有效期、后续各拍保持等距网格。
  - 时钟域与漂移：每次 tick 只读一次音频时钟、同拍细分共享基准、120 BPM 连续 64 拍绝对时间严格等距；引擎按绝对 `at` 起播、8 种音色尾音统一不超过 0.1s、`when` 兼容路径。
  - YIN：A4 440Hz、E2、E4、含泛音复合音、静音 / 极弱 / 白噪声拒绝；频率 → 音名与音分；无麦克风 / 权限拒绝的错误码。
- **节拍器界面**（`src/components/tools/__tests__/metronome.test.tsx`）
  - 默认 4/4、120 BPM 与四个拍子格的重音-弱拍-次强-弱拍；开始 / 停止、拍点高亮与设置持久化。
  - ± 按钮、方向键与圆盘滑块调速（含 10 / 300 边界）；点击拍子循环强弱并保存。
  - 节奏型抽屉：10 种选项、选择后更新该拍、Esc / 关闭按钮、长按 520ms 打开且不误切强弱。
  - 拍号：快捷拍号套用常用强弱、± 改拍数保留编辑、改分母、重置强弱、全局细分切换。
  - 重拍 / 次强 / 常规三组音色选择（各 8 种，共 24 个单选项）、选中试听力度与保存、试听按钮；重拍振动开关；定时启用、剩余时间显示与到点自动停止。
  - 预设保存 / 载入 / 同名覆盖 / 空名称自动命名 / 删除。
  - Tap Tempo 测速、跟歌对齐开关 / 点拍 / 已对齐状态 2 秒后失效 / 开始时传入锚点；调音器无麦克风环境提示与切走页签释放。
- **交互与联动**（`src/components/__tests__/instruments.test.tsx`、`src/components/__tests__/rhythm.test.tsx`、`src/components/tools/__tests__/tools.test.tsx`、`src/pages/__tests__/pages.test.tsx`）
  - 点击钢琴键 / 吉他品位显示音名与唱名 / 弦品音名，并回调正确数据；pointerdown 按下立即触发、随后的 click 不重复触发、长按超过 1 秒抬起也不重复响、多指独立与键盘操作仍可用。
  - 跨课路由切换不残留上一课小练习状态（通过第 1 课进入第 2 课、再进入第 3 课均显示本课第 1 题，进度与完成状态一致）。
  - 三和弦搭建台、音阶探索器、和弦进行、进阶实验室中钢琴与指板同步。
  - 五度圈切换调后调号、音阶、和弦列表同步更新；关系小调与等音调切换。
  - 音符时值搭建台：默认填满 4 拍、已满 / 放不下的具体提示、撤销与清空、快速填入、BPM 调节、播放 / 停止。
  - 拍号实验室：默认 4/4、切换 3/4 / 2/4 / 6/8 后拍点数与强弱规律同步更新、播放带重音的点击声。
  - 节奏型练习场：切换节奏型更新积木与重音标记、跟拍按钮计数与清零、播放先进入预备拍。
  - 听辨题（`listen`）：播放 / 停止音频、答错显示正确答案与解析并写入错题本、答对正常结算通过。
  - 答错小练习或听音题时显示具体原因并写入错题本；未通过可重试；通过后标记完成并显示结果回顾。
  - 所有课程无需前置即可直接进入；首页卡片、课程页与底部“下一课”导航均不显示锁定提示。
  - 底部浮动导航含乐理 / 工具 / 我的三项，切页高亮正确；乐理页无工具箱快捷模块，工具箱页无说明卡片，我的页包含进度概览、错题本、听音统计与备份。
  - 具体工具页底部导航切换为钢琴 / 指板 / 和弦 / 五度圈 / 听音 / 节拍器六个工具，旧顶部工具标签栏不存在，切换工具后高亮同步。
  - 节奏篇顺序与直达：`lesson-9` / `lesson-10` / `lesson-11` 排在准备篇之后，所有课时无需前置即可进入；旧 `lesson-3` 保留原 ID；首页建议下一课指向第 3 课节奏课。
  - 从课程打开工具保留当前和弦，返回时恢复滚动位置；刷新后进度仍在。
  - 虚拟钢琴电脑键盘输入、指板点击与角色切换、和弦探索器转位；听音练习支持四种模式切换并记住题型，先播放后作答、单音参考音、解析与错题统计正常；虚拟钢琴 / 指板工具按下即发声且 click 不重复播放。
  - 第 7 课和声小调、第 9 课小调级数进行的正文与测验；指板琴弦第 1 弦最细、第 6 弦最粗；课程顺序与模块数量同步为 5 模块 11 课。

此外在真实 Chrome 中验证了键盘焦点移动、SVG 命中区域、返回课程滚动恢复、音频状态切换以及 1440 / 1024 / 768 / 390 视口无页面横向溢出。节拍器另用无头 Chrome 实测：真实点击开始 / 停止、拍点高亮轮转、节奏型抽屉、音色 / 调音器 / 定时 / 预设页签、伪麦克风下的调音器状态，以及 1440 / 1024 / 768 / 390 视口与 6 拍 / 16 拍时无页面横向溢出。

## 默认决策与首版范围

遵循[《初版方案》](docs/archive/初版方案.md)的默认决策：

- 课程正文全部原创重写；Musicca、MusicTheory.net、Teoria 与自由派音乐理论仅作为课程结构与交互设计参考，未复制正文、图片、音频或播放器。
- 主色角色体系固定；字母音名为主、唱名为辅；桌面和平板横屏优先，同时保证手机可用。
- 首版**不包含**：麦克风识别（v2 的调音器仅做单音基频检测，不做麦克风记谱或听辨评分）、MIDI 输入、云端账户、社交排行榜、教师后台、用户上传课程、真实乐器采样、完整爵士 / 古典理论库。
- 音频为 Web Audio API 实时合成（三角波 / 正弦波 / 锯齿波 / 方波 + 包络、滤波与噪声 + 包络），不依赖采样文件；首次点击后解锁音频上下文。节拍器的 8 种点击音色同样是实时合成（清脆 / 木质 / 机械 / 电子，以及底鼓 / 军鼓 / 踩镲 / 叮叮镲四种架子鼓音色），重拍 / 次强 / 常规三档可分别选择。
- 课程不设顺序锁定，所有课时均可直接进入；小练习 60% 通过线用于标记完成与记录成绩。错题与进度只保存在当前浏览器，清除浏览器数据会一并清除。
- 课程范围定位为“入门到进阶”：不展开低音 / 中音谱号、复杂复拍子、离调转调与高级爵士和声。
- 节奏篇（v2）：放在准备篇之后作为模块 02，共 3 课（新 ID `lesson-9` / `lesson-10` / `lesson-11`，旧 ID 不变，课号顺延为 3–5 与 6–11）；接受 `listen` 听辨题型；课内交互自带节奏播放。独立「节拍器」已作为工具箱第 6 个工具落地（M1.5，先 Web 版）：保留调音器与跟歌对齐，练习统计 / 练琴日历后置，人声数拍与社区 WebView 不移植；课程暂不与节拍器联动；后续再打包进 Android 客户端。客户端与静态网页版方案见 [v2 方案](docs/方案-v2.md)。

## 文档

- [项目文档索引](docs/README.md)
- [当前方案（v2）：节奏篇与 Tauri 移动客户端](docs/方案-v2.md)
- [初版方案（归档）](docs/archive/初版方案.md)

## 依赖与许可说明

- `tonal`（MIT）：音名、音程、和弦、音阶与调性计算。
- `react` / `react-dom` / `react-router-dom`（MIT）。
- `@mdx-js/rollup`、`remark-gfm`（MIT）：课程 MDX 正文与表格支持。
- `@fontsource-variable/fraunces`、`@fontsource-variable/manrope`（SIL OFL 1.1）：本地打包的拉丁字母与数字字体；中文使用系统字体回退。
- 开发与测试：`vite`、`typescript`、`vitest`、`jsdom`、`@testing-library/*`。
