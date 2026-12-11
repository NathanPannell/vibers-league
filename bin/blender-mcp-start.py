import bpy, addon_utils
addon_utils.enable("blender_mcp", default_set=True, persistent=True)
def go():
    try:
        bpy.context.scene.blendermcp_auto_start_server = True
        import blender_mcp
        blender_mcp._blendermcp_schedule_auto_start(0.2)
        print("MCP autostart scheduled")
    except Exception as e:
        print("MCP start error", e)
    return None
bpy.app.timers.register(go, first_interval=1.0)
