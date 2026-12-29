# 拼音标注工具 (Pinyin-Tool)

[![CI](https://github.com/shengdabai/Pinyin-Tool/actions/workflows/ci.yml/badge.svg)](https://github.com/shengdabai/Pinyin-Tool/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

免费开源的**离线浏览器中文拼音与 4 声调配色练习纸工作台** + **macOS Python 桌面批量标注工具**。支持全部 5 种标准拼音风格（`TONE` / `TONE2` / `TONE3` / `NORMAL` / `FIRST_LETTER`）、`<ruby>` 练习纸打印、Anki TSV 闪卡导出、繁简转换与多文件批量处理。

在线体验：<https://shengdabai.github.io/Pinyin-Tool/>

## 在线离线工作台（Browser Studio）

`public/` 目录提供零 CDN、100% 本地运行的浏览器工作台（内置 8,836 个常用简繁汉字与 8,411 条多音字词组）：

- **5 种拼音风格**：标准声调（`zhōng wén`）、元音后标调（`zho1ng we2n`）、末尾数字声调（`zhong1 wen2`）、无声调（`zhong wen`）、首字母（`z w`）。
- **4 声调色盲安全 `<ruby>` 练习纸**：高对比度声调配色 + 可选声调数字徽章 + 打印友好布局。
- **一键导出**：纯拼音、转义安全的 Ruby HTML、Markdown 对照表、Anki `.tsv` 闪卡。
- **长文本与可靠性**：支持最高 50,000 字分段异步处理与分页渲染、中文输入法 IME 组字保护、断网状态提示、剪贴板受限回退以及本地草稿自动恢复。

本地预览或 Docker 自托管：

```sh
python3 -m http.server 7860 --directory public --bind 127.0.0.1
# 或通过 Docker 启动（监听 7860 端口）：
docker build -t pinyin-tool . && docker run -p 7860:7860 pinyin-tool
```

## 运行 macOS Python 桌面工具

从仓库根目录运行。桌面 GUI 需要支持 Tkinter 的 Python 3（纯转换函数已解耦 `tkinter` 与 `pyperclip`，可在无头环境中直接导入调用）：

```sh
python3 -m venv venv
venv/bin/python -m pip install -r requirements.txt
venv/bin/python pinyin_tool.py
```

批量处理读取 UTF-8 文本，并在指定目录生成 `原文件名_pinyin.扩展名`。已有同名输出不会被覆盖，同名冲突、符号链接目标或无法解码的文件会单独报告失败。macOS 服务与全局快捷键为可选集成，详见 [Automator 设置说明](docs/automator_setup.md) 和 [使用说明](docs/usage.md)。

## 测试与验证

```sh
python3 -B -m unittest -v test_types test_security test_pinyin_tool test_pinyin_functions
npm test
```

## 目录结构

```text
.
├── public/                     # 零 CDN 离线浏览器工作台 (index.html, styles.css, app.js, pinyin-dict.js, llms.txt, robots.txt, sitemap.xml)
├── tests/web.test.mjs          # Node 原生浏览器引擎与 SEO/安全契约测试
├── pinyin_tool.py              # 桌面应用主入口与 5 风格拼音转换逻辑
├── pinyin_types.py             # 类型定义与常量
├── requirements.txt            # Python 依赖清单
├── package.json                # 零依赖 Node 测试脚本与 lockfile
├── docs/                       # Automator 设置与使用说明
├── scripts/                    # AppleScript 快捷脚本
├── test_*.py / test_service.sh # Python 单元测试、安全回归与服务测试
├── Dockerfile                  # 端口 7860 静态工作台容器镜像
└── LICENSE                     # MIT 开源许可证
```

## 许可证与联系

本项目采用 [MIT License](LICENSE) 开源。中文商务沟通辅导与对外汉语学校服务请访问 [zturnsgo.com](https://zturnsgo.com/?utm_source=pinyin-tool&utm_medium=tool&utm_campaign=study-cta)，公开联系：`tony@zturnsgo.com`。
