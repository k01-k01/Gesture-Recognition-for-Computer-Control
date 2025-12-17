# 手势识别系统

这是一个可以识别手势并能操控鼠标完成不同任务的系统。

## 核心功能

- 🖐️ 单指滑动控制光标
- ✌️ 双指/Rock 执行鼠标单击
- 👌 OK 手势控制页面滚动


## 技术栈

### 前端
- Vue 3 (Composition API)
- MediaPipe Tasks Vision (手势识别)
- TypeScript
- Vite (构建工具)

### 后端
- Python 3.10
- FastAPI
- WebSockets
- pynput (用于控制鼠标)


## 文件结构

```
gesture/
├── backend/                    # Python后端
│   ├── router/
│   │   └── ws.py              # WebSocket路由和处理
│   ├── main.py                # FastAPI主文件
│   │
│   └── requirements.txt       # Python依赖
├── public/
│   └── mediapipe/             # MediaPipe模型和WASM文件
├── src/
│   └── hand_landmark/         # 手势识别核心代码
│       ├── detector.ts        # 手势检测器
│       ├── gesture_handler.ts # 手势处理器
│       └── VideoDetector.vue  # 视频检测组件
├── index.html                 # 入口HTML文件
├── package.json               # 项目依赖
└── vite.config.js            # Vite配置文件
```

## 安装和运行

### 后端

1. 安装Python依赖:
   ```
   pip install -r backend/requirements.txt
   ```

2. 启动WebSocket服务器:
   ```
   python backend/main.py
   ```

### 前端

1. 安装前端依赖:
   ```
   npm install
   ```

2. 启动开发服务器:
   ```
   npm run dev
   ```



## 使用说明

1. 确保摄像头可用并授予权限
2. 启动后端WebSocket服务器
3. 启动前端开发服务器
4. 打开浏览器访问应用
5. 使用以下手势进行控制:

| 手势 | 功能 |
|------|------|
| 单指竖起 | 控制光标移动 |
| 双指竖起 或 Rock手势 | 鼠标单击 |
| 拇指和食指捏合上下移动 | 页面滚动 |


## 工作原理

1. 使用 MediaPipe 的 HandLandmarker 检测手部关键点
2. 根据关键点位置判断手势类型
3. 通过 WebSocket 将手势操作发送到后端
4. 后端解析操作并通过 pynput 控制系统鼠标

## 自定义

### 修改手势功能
如果需要修改手势功能，可以编辑 [gesture_handler.ts](src/hand_landmark/gesture_handler.ts) 文件。

### 修改后端行为
如果需要修改后端控制行为，可以编辑 [backend/router/ws.py](backend/router/ws.py) 文件。

# 效果展示
<img width="1873" height="897" alt="image" src="https://github.com/user-attachments/assets/9b230e51-1e80-4400-a571-a3882e770f96" />


