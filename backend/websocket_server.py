import asyncio
import websockets
import json
import logging
from pynput import mouse, keyboard

# 设置日志
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# 初始化鼠标和键盘控制器
mouse_controller = mouse.Controller()
keyboard_controller = keyboard.Controller()

# 存储连接的客户端
connected_clients = set()

async def handle_message(websocket, message):
    """处理从客户端接收到的消息"""
    try:
        data = json.loads(message)
        msg_type = data.get('type')
        
        if msg_type == 'mouse_move':
            # 处理鼠标移动
            x = data.get('data', {}).get('x', 0)
            y = data.get('data', {}).get('y', 0)
            mouse_controller.position = (x, y)
            logger.info(f"移动鼠标到: ({x}, {y})")
            
        elif msg_type == 'mouse_click':
            # 处理鼠标点击
            mouse_controller.click(mouse.Button.left, 1)
            logger.info("鼠标点击")
            
        elif msg_type == 'mouse_scroll_up':
            # 处理向上滚动
            mouse_controller.scroll(0, 3)
            logger.info("向上滚动")
            
        elif msg_type == 'mouse_scroll_down':
            # 处理向下滚动
            mouse_controller.scroll(0, -3)
            logger.info("向下滚动")
            
        elif msg_type == 'send_keys':
            # 处理按键发送
            key_str = data.get('data', {}).get('key_str', '')
            if key_str:
                keyboard_controller.type(key_str)
                logger.info(f"发送按键: {key_str}")
                
        else:
            logger.warning(f"未知消息类型: {msg_type}")
            
    except json.JSONDecodeError:
        logger.error("无效的JSON格式")
    except Exception as e:
        logger.error(f"处理消息时出错: {e}")

async def client_handler(websocket):
    """处理客户端连接"""
    # 添加客户端到连接集合
    connected_clients.add(websocket)
    logger.info(f"新客户端连接: {websocket.remote_address}")
    
    try:
        async for message in websocket:
            await handle_message(websocket, message)
    except websockets.exceptions.ConnectionClosed:
        logger.info(f"客户端断开连接: {websocket.remote_address}")
    except Exception as e:
        logger.error(f"处理客户端消息时出错: {e}")
    finally:
        # 从连接集合中移除客户端
        connected_clients.discard(websocket)

async def start_websocket_server():
    """启动WebSocket服务器"""
    start_server = await websockets.serve(client_handler, "127.0.0.1", 62334)
    logger.info("WebSocket服务器启动在 ws://127.0.0.1:62334")
    await start_server.wait_closed()

if __name__ == "__main__":
    asyncio.run(start_websocket_server())