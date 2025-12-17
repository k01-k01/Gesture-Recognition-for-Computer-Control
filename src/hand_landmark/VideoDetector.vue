<template>
  <div v-if="!camera_premission">
    <div style="color: red; padding: 20px;">
      <h2>获取摄像头权限失败</h2>
      <p>请确保已授予摄像头权限，并且没有其他应用程序正在使用摄像头。</p>
    </div>
  </div>

  <div v-else>
    <div class="header">
      <h1>手势识别控制系统</h1>
      <div>FPS: {{ FPS }}</div>
    </div>
    
    <div class="container">
      <div class="main-content">
        <div class="hand-detection">
          <video
            ref="videoElement"
            class="input-video"
            :width="VIDEO_WIDTH"
            :height="VIDEO_HEIGHT"
            autoplay
            style="display: none"
          ></video>
          <canvas
            ref="canvasElement"
            class="output-canvas"
            :width="VIDEO_WIDTH"
            :height="VIDEO_HEIGHT"
          ></canvas>
        </div>
        
        <!-- 将当前手势显示移到检测框下方 -->
        <div class="current-gesture-display" v-if="currentGesture">
          <h2>当前识别手势: {{ getCurrentGestureName() }}</h2>
        </div>
      </div>
      
      <div class="gesture-guide">
        <h2>手势操作指南</h2>
        <div class="gesture-list">
          <div 
            v-for="gesture in gestures" 
            :key="gesture.name"
            class="gesture-item"
            :class="{ active: currentGesture === gesture.type }"
          >
            <div class="gesture-icon">{{ gesture.icon }}</div>
            <div class="gesture-info">
              <h3>{{ gesture.name }}</h3>
              <p>{{ gesture.description }}</p>
            </div>
          </div>
        </div>
        
        <!-- 演示区域 -->
        <div class="demo-area">
          <h3>实时效果演示</h3>
          <div class="click-demo" :class="{ clicked: isClicked }">
            <p>点击演示区域</p>
          </div>
          
          <div class="scroll-demo">
            <p>滚动演示区域</p>
            <div class="scroll-content" :style="{ transform: `translateY(${scrollPosition}px)` }">
              <div v-for="n in 10" :key="n" class="scroll-item">
                内容项目 {{ n }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, reactive } from 'vue'
import { Detector, HandGesture } from './detector'

// 常量定义
const VIDEO_WIDTH = 900
const VIDEO_HEIGHT = 700

// 组件状态
const videoElement = ref(null)
const canvasElement = ref(null)
const detector = ref(new Detector())
const lastVideoTime = ref(-1)
const FPS = ref(0)
const camera_premission = ref(false)
const currentGesture = ref('')
const isClicked = ref(false)
const scrollPosition = ref(0)

// 手势列表
const gestures = reactive([
  {
    name: '鼠标移动',
    type: HandGesture.ONLY_INDEX_UP,
    icon: '👆',
    description: '竖起食指，在框内移动控制鼠标'
  },
  {
    name: '鼠标点击',
    type: HandGesture.INDEX_AND_MIDDLE_UP,
    icon: '✌️',
    description: '竖起食指和中指，执行鼠标左键点击'
  },
  {
    name: 'Rock手势',
    type: HandGesture.ROCK_GESTURE,
    icon: '🤟',
    description: 'Rock手势，同样执行鼠标左键点击'
  },
  {
    name: '页面滚动',
    type: HandGesture.SCROLL_GESTURE_2,
    icon: '👌',
    description: '拇指与食指捏合，上下移动控制页面滚动'
  }
])

onMounted(() => {
  navigator.mediaDevices.getUserMedia({ video: true }).then((stream) => {
    camera_premission.value = true
    stream.getTracks().forEach((track) => track.stop())
  })
})

const getCurrentGestureName = () => {
  const gesture = gestures.find(g => g.type === currentGesture.value)
  return gesture ? gesture.name : '未知手势'
}

// 绘制相关方法
const drawMouseMoveBox = (ctx) => {
  ctx.strokeStyle = "rgb(255, 0, 255)"
  ctx.lineWidth = 2
  ctx.strokeRect(50, 50, VIDEO_WIDTH - 100, VIDEO_HEIGHT - 100)
}

const frameCount = ref(0)
const fpsUpdateInterval = 1000 // 每秒更新一次 FPS
const lastFpsTime = ref(0)
const drawFPS = (ctx) => {
  const now = performance.now()
  frameCount.value++

  if (now - lastFpsTime.value >= fpsUpdateInterval) {
    FPS.value = frameCount.value
    frameCount.value = 0
    lastFpsTime.value = now
  }
}

const drawHandLandmarks = (ctx, hand, color) => {
  hand.landmarks.forEach((landmark) => {
    ctx.beginPath()
    ctx.arc(
      landmark.x * VIDEO_WIDTH,
      landmark.y * VIDEO_HEIGHT,
      5,
      0,
      2 * Math.PI
    )
    ctx.fillStyle = color
    ctx.fill()
  })
}

// 主要检测逻辑
const predictWebcam = async () => {
  const video = videoElement.value
  const canvas = canvasElement.value
  const ctx = canvas.getContext("2d")

  if (video.currentTime !== lastVideoTime.value) {
    lastVideoTime.value = video.currentTime
    const detection = await detector.value.detect(video)

    // 绘制视频帧
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    // 翻转绘制
    ctx.save()
    ctx.translate(canvas.width, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    // 绘制手势点
    if (detection.leftHand) {
      drawHandLandmarks(ctx, detection.leftHand, "red")
    }
    if (detection.rightHand) {
      drawHandLandmarks(ctx, detection.rightHand, "blue")
    }

    // 恢复绘制状态
    ctx.restore()

    // 绘制鼠标移动框
    drawMouseMoveBox(ctx)

    // 手势处理
    await detector.value.process(detection)

    // 绘制FPS
    drawFPS(ctx)
  }

  requestAnimationFrame(predictWebcam)
}

const initializeCamera = async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: VIDEO_WIDTH,
        height: VIDEO_HEIGHT,
      },
      audio: false,
    })
    videoElement.value.srcObject = stream
    videoElement.value.addEventListener("loadeddata", predictWebcam)
  } catch (error) {
    console.error("无法访问摄像头:", error)
  }
}

const stopCamera = () => {
  if (videoElement.value?.srcObject) {
    videoElement.value.srcObject.getTracks().forEach((track) => track.stop())
  }
}

// 生命周期钩子
onMounted(async () => {
  await detector.value.initialize()
  // 注册当前手势更新回调
  if (detector.value.gestureHandler) {
    detector.value.gestureHandler.setCurrentGestureCallback((gesture) => {
      // 只更新我们想要显示的手势
      if ([HandGesture.ONLY_INDEX_UP, HandGesture.INDEX_AND_MIDDLE_UP, 
           HandGesture.ROCK_GESTURE, HandGesture.SCROLL_GESTURE_2].includes(gesture)) {
        currentGesture.value = gesture
        
        // 演示点击效果
        if (gesture === HandGesture.INDEX_AND_MIDDLE_UP || gesture === HandGesture.ROCK_GESTURE) {
          handleClickDemo()
        }
      } else {
        currentGesture.value = ''
      }
    })
    
    // 注册滚动回调
    detector.value.gestureHandler.setScrollCallback((direction) => {
      handleScrollDemo(direction)
    })
  }
  await initializeCamera()
})

// 点击演示
const handleClickDemo = () => {
  isClicked.value = true
  setTimeout(() => {
    isClicked.value = false
  }, 200)
}

// 滚动演示
const handleScrollDemo = (direction) => {
  if (direction === 'up') {
    scrollPosition.value += 20
  } else if (direction === 'down') {
    scrollPosition.value -= 20
  }
  
  // 限制滚动范围
  scrollPosition.value = Math.max(Math.min(scrollPosition.value, 50), -200)
}

onBeforeUnmount(() => {
  stopCamera()
})
</script>

<style scoped>
/* 页面基础样式 */
.header {
  text-align: center;
  margin-bottom: 20px;
  padding: 20px;
  background-color: #f8f9fa;
  border-radius: 8px;
}

.header h1 {
  margin: 0;
  color: #333;
}

.container {
  display: flex;
  gap: 30px;
  max-width: 1400px;
  margin: 0 auto;
  padding: 0 30px;
}

.main-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-width: 700px;
}

.hand-detection {
  position: relative;
  border: 2px solid #007bff;
  border-radius: 8px;
  overflow: hidden;
  background-color: #000;
}

.output-canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.gesture-guide {
  width: 400px;
  flex-shrink: 0;
}

.gesture-list {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.gesture-item {
  display: flex;
  align-items: center;
  padding: 15px;
  border: 1px solid #ddd;
  border-radius: 8px;
  background-color: #fff;
  transition: all 0.3s ease;
}

.gesture-item.active {
  border-color: #007bff;
  background-color: #e3f2fd;
  transform: translateY(-2px);
  box-shadow: 0 4px 8px rgba(0, 123, 255, 0.2);
}

.gesture-icon {
  font-size: 24px;
  margin-right: 15px;
  width: 40px;
  text-align: center;
}

.gesture-info h3 {
  margin: 0 0 5px 0;
  color: #333;
}

.gesture-info p {
  margin: 0;
  color: #666;
  font-size: 14px;
}

/* 演示区域样式 */
.demo-area {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid #ddd;
}

.demo-area h3 {
  margin-top: 0;
  color: #333;
}

.click-demo {
  height: 60px;
  background-color: #e9ecef;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  margin-bottom: 20px;
  transition: all 0.2s ease;
  border: 2px solid #6c757d;
}

.click-demo.clicked {
  background-color: #28a745;
  color: white;
  border-color: #28a745;
  transform: scale(0.98);
}

.scroll-demo {
  height: 150px;
  overflow: hidden;
  border: 2px solid #6c757d;
  border-radius: 4px;
  position: relative;
}

.scroll-content {
  transition: transform 0.1s ease;
}

.scroll-item {
  height: 30px;
  padding: 5px;
  border-bottom: 1px solid #ddd;
  display: flex;
  align-items: center;
}

.current-gesture-display {
  text-align: center;
  padding: 15px;
  background-color: #007bff;
  color: white;
  border-radius: 8px;
  max-width: 640px;
}

.current-gesture-display h2 {
  margin: 0;
  font-size: 1.2em;
}
</style>