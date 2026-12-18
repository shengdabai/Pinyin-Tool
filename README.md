# 拼音标注工具 (Pinyin Annotation Tool)

[![CI](https://github.com/shengdabai/pinyin-tool/actions/workflows/ci.yml/badge.svg)](https://github.com/shengdabai/pinyin-tool/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

本地处理中文文本的 macOS 桌面工具。支持带声调、数字声调、无声调和首字母四种输出，也可做繁简转换和批量处理。

## 运行桌面工具

从包含 [pinyin_tool.py](pinyin_tool.py) 的仓库根目录运行。需要支持 Tkinter 的 Python 3，仓内 CI 使用 Python 3.11。

```sh
python3 -c 'import tkinter'
python3 -m venv venv
venv/bin/python -m pip install -r requirements.txt
venv/bin/python pinyin_tool.py
```

程序会打开一个桌面窗口。输入「你好」，选带声调的格式并点击转换，可得到 `nǐ hǎo`。点击复制才把结果写入系统剪贴板。按 [requirements.txt](requirements.txt) 安装会包含 OpenCC 兼容库。仅当其无法导入时，繁简转换退回到覆盖有限的字表。

批量处理读取 UTF-8 文本，并在指定目录生成 `原文件名_pinyin.扩展名`。已有同名输出不会被覆盖，同名冲突或无法解码的文件会单独报告失败。建议先用小样本核对格式和多音字。

## 快捷键与网页预览

- macOS 服务和全局快捷键是可选集成，不是桌面程序的前置条件。先读 [Automator 设置说明](docs/automator_setup.md) 和 [使用说明](docs/usage.md)。安装脚本可能打开系统界面，或引导配置辅助功能权限和快捷键。只想转换文本时，不必运行安装脚本。
- [public/index.html](public/index.html) 是静态介绍页，不提供浏览器内拼音转换。可用以下命令做本机预览，并在同一台机器访问 `http://127.0.0.1:4173/`，停止时按 Ctrl+C：

  ```sh
  python3 -m http.server --bind 127.0.0.1 --directory public 4173
  ```

- 静态介绍页含历史功能与定价文案，其中五种样式及教师版权益不代表当前代码。当前桌面代码不检查付费账号，批量处理已包含。自定义词典和 PDF 导出仍不是现有功能。
- [Dockerfile](Dockerfile) 构建 Python 镜像，默认入口仍是桌面程序。容器能构建不代表有可访问的网页转换服务。

## 离线核对

按上方步骤装好依赖后，从仓库根目录运行，不启动桌面窗口：

```sh
venv/bin/python -B -m unittest -v test_pinyin_tool test_pinyin_functions test_types
```

测试用合成文本核对输出样式、繁简转换、批量输出及覆盖保护。另有 [安全回归](test_security.py)，其中原生 AppleScript 用例依赖 macOS，安装器用例使用替身。不要把单测或静态网页预览视作对桌面窗口、剪贴板或全局快捷键的实机验收。

## 目录结构

```text
.
├── pinyin_tool.py              # 桌面应用主入口与拼音转换逻辑
├── pinyin_types.py             # 类型定义与常量
├── requirements.txt            # Python 依赖清单
├── docs/                       # Automator 设置与使用说明
├── public/index.html           # 静态介绍页
├── scripts/                    # AppleScript 快捷脚本
├── test_*.py / test_service.sh # 单元测试、安全回归与服务测试
├── *.sh / *.scpt               # 可选 macOS Automator 服务安装与诊断脚本
├── Dockerfile                  # Python 容器镜像定义
└── LICENSE                     # MIT 开源许可证
```

## 许可证与支持

本项目采用 [MIT License](LICENSE) 开源。欢迎 [赞助支持](https://github.com/sponsors/shengdabai)。
