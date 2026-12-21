# SplitEcho · 训练集与测试集文本查重

[在线体验](https://kennylee91.github.io/SplitEcho/?lang=zh&t=85&row=898) · [下载浏览器插件](https://github.com/KennyLee91/SplitEcho/releases/latest/download/SplitEcho.zip) · [离线单文件版](https://github.com/KennyLee91/SplitEcho/releases/latest/download/SplitEcho.html) · [English](../README.md)

![中文界面，查看训练集和测试集之间的文字差异](preview-zh.png)

## 先看一个容易误判的例子

打开[第 898 条测试文本](https://kennylee91.github.io/SplitEcho/?lang=zh&t=100&row=898)，点击 **100%**。两句话里 cards 和 currencies 的位置对调了。把归一化后的文本逐字滑动，每次取三个连续字符，两边去重后恰好都得到相同的 39 种片段。相似度满分，原文仍有差异。

这个例子取自 [PolyAI 的 BANKING77 原始划分](https://github.com/PolyAI-LDN/task-specific-datasets/tree/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data)，共 10,003 条训练文本和 3,080 条测试文本。逐字相同的测试文本为 0 条。统一 Unicode、大小写和空白后，有 7 条相同。阈值设为 85% 时，一共得到 108 条待复核测试文本，对应 118 对匹配，5 条测试文本至少有一对标签不同。

[试试另一条样本](https://kennylee91.github.io/SplitEcho/?lang=zh&t=85&row=1673)。它只差一个复数词尾，标签却涉及不同物品。需要结合标注规则核对。工具不会自动判定数据泄漏、误标或模型成绩虚高。

## 从 GitHub 打开公开文件

1. 先解压 [SplitEcho.zip](https://github.com/KennyLee91/SplitEcho/releases/latest/download/SplitEcho.zip)。GitHub 自动生成的源码压缩包需要另行构建。
2. 在 Chrome 或 Edge 116 及以上版本打开 `chrome://extensions` 或 `edge://extensions`。开启开发者模式，选择“加载已解压的扩展程序”，选中含 `manifest.json` 的目录。
3. 打开 [train.csv](https://github.com/PolyAI-LDN/task-specific-datasets/blob/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data/train.csv)，点击工具栏里的 SplitEcho，在文件名下点“设为训练集”。再打开 [test.csv](https://github.com/PolyAI-LDN/task-specific-datasets/blob/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data/test.csv)，设为测试集。
4. 点“比较数据”，确认文本列是 `text`，标签列是 `category`，再点“开始比对”。

也可以在普通网页上选中多行文本，分别存入两侧。点 × 可清空暂存区。读取公开文件会请求 GitHub 的原始文件地址，不携带浏览器 Cookie、查询参数或来源页。**私有数据请从本地导入**。每侧暂存上限为 1.5 MB，暂存数据在当前浏览器会话的内存中保留至清空或会话结束。

## 导入、复核和导出

- [在线版](https://kennylee91.github.io/SplitEcho/?lang=zh)和离线 HTML 都可直接导入。支持有表头的 CSV、TSV、每行一个对象的 JSONL、每行一条的纯文本。请使用 UTF-8。每侧最多 6 MiB 和 50,000 条记录。两侧归一化后的文本合计最多 300 万个 UTF-16 单元。
- 文件可分别指定格式、文本列和可选标签列。行号按去掉表头后的记录从 1 开始编号，跳过空文本时保留原编号。CSV 引号中的换行仍属于同一条记录。
- 拖动阈值曲线，按“逐字相同、归一化相同、近似”的优先顺序给每条测试文本归类。多个匹配可在训练集一侧的下拉菜单里切换。“标签不同”会检查所有匹配，要求双方都有非空标签。
- 输入 `#1673` 或关键词搜索。用 J / K 切换测试条目，F 标记当前匹配。导出 JSON 报告、全部匹配 CSV，或只导出已标记的匹配。报告省略原文、文件名和标签值。分享前仍需判断行号和统计信息能否公开。
- 标记仅在当前比对中保留。换数据或关闭页面前先导出。相似度不能识别所有意译、翻译、实体重合或时间泄漏。

## 命令行

下载 [splitecho.mjs](https://github.com/KennyLee91/SplitEcho/releases/latest/download/splitecho.mjs)，用 Node.js 24 或更高版本运行，无需安装依赖。

```sh
node splitecho.mjs --demo
node splitecho.mjs train.csv test.csv --text text --threshold 85 --json > audit.json
node splitecho.mjs train.csv test.csv --fail-on normalized
```

最后一条命令遇到逐字或归一化相同的文本时退出码为 1。输入错误或超过资源限制时退出码为 2。[算法、验证与限制](method.md) · [数据与引用](../NOTICE.md)

示例数据 © PolyAI Limited，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。示例中的原始文件无损打包，标注高亮和匹配结果由 SplitEcho 生成。
