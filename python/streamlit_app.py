"""
Python Streamlit Application Launcher
Alternative Pure-Python Interactive Dashboard Engine
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from python.data.aerospace_data import AEROSPACE_COMPONENTS, WORK_ORDERS
from python.devices.device_service import global_device_service

def run_streamlit_dashboard():
    try:
        import streamlit as st
        st.set_page_config(page_title="Aerospace Physical AI (Python)", layout="wide")
        st.title("✈️ Aerospace Physical AI Platform (Python Dashboard)")
        st.subheader("AS9100 Rev D Multimodal Quality & Hardware Monitoring")

        st.metric(label="Total Monitored Parts", value=len(AEROSPACE_COMPONENTS))
        st.metric(label="Active Work Orders", value=len(WORK_ORDERS))
        st.metric(label="Hardware Adapters Active", value=len(global_device_service.adapters))

        st.dataframe(AEROSPACE_COMPONENTS)
    except ImportError:
        print("Streamlit not installed. Run via `python/app.py` or `python/server.py`.")

if __name__ == "__main__":
    run_streamlit_dashboard()
